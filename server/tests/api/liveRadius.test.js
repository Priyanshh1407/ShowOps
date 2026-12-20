const request = require('supertest');
const app = require('../../src/app');
const { seedRig } = require('../helpers');

async function openDim3(showId, ids) {
  const res = await request(app)
    .post(`/api/shows/${showId}/incidents`)
    .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });
  return res.body.data._id;
}

// Add a new PAR and plug it into DIM-3, the way the Rig page does.
async function plugNewParIntoDim3(showId, ids) {
  const created = await request(app)
    .post(`/api/shows/${showId}/equipment`)
    .send({ code: 'PAR-99', name: 'Late PAR', type: 'fixture', department: 'lighting' });
  const newId = created.body.data._id;
  const dim3 = await request(app).get(`/api/shows/${showId}/equipment`);
  const feeds = dim3.body.data.find((e) => e.code === 'DIM-3').feeds;
  await request(app)
    .patch(`/api/equipment/${ids['DIM-3']}`)
    .send({ feeds: [...feeds, newId] });
  return newId;
}

describe('live blast radius on open incidents', () => {
  it('starts equal to the snapshot', async () => {
    const { showId, ids } = await seedRig();
    const id = await openDim3(showId, ids);

    const res = await request(app).get(`/api/incidents/${id}`);

    expect(res.body.data.liveRadius.affectedEquipment.sort()).toEqual(
      [...res.body.data.blastRadius.affectedEquipment].sort(),
    );
  });

  it('picks up a light plugged in later, but never touches the snapshot', async () => {
    const { showId, ids } = await seedRig();
    const id = await openDim3(showId, ids);
    await plugNewParIntoDim3(showId, ids);

    const res = await request(app).get(`/api/incidents/${id}`);

    expect(res.body.data.liveRadius.affectedEquipment).toContain('PAR-99');
    expect(res.body.data.blastRadius.affectedEquipment).not.toContain('PAR-99'); // frozen record
  });

  it('shows it in the incident list as well', async () => {
    const { showId, ids } = await seedRig();
    await openDim3(showId, ids);
    await plugNewParIntoDim3(showId, ids);

    const res = await request(app).get(`/api/shows/${showId}/incidents`);

    expect(res.body.data[0].liveRadius.affectedEquipment).toContain('PAR-99');
    expect(res.body.data[0].blastRadius.affectedEquipment).not.toContain('PAR-99');
  });

  it('drops a light that is unplugged again', async () => {
    const { showId, ids } = await seedRig();
    const id = await openDim3(showId, ids);
    const newId = await plugNewParIntoDim3(showId, ids);
    const eq = (await request(app).get(`/api/shows/${showId}/equipment`)).body.data;
    const feeds = eq.find((e) => e.code === 'DIM-3').feeds.filter((f) => f !== newId);
    await request(app).patch(`/api/equipment/${ids['DIM-3']}`).send({ feeds });

    const res = await request(app).get(`/api/incidents/${id}`);

    expect(res.body.data.liveRadius.affectedEquipment).not.toContain('PAR-99');
  });

  it('is not computed once the incident is worked around (mitigated)', async () => {
    const { showId, ids } = await seedRig();
    const id = await openDim3(showId, ids);
    for (const to of ['acknowledged', 'mitigating', 'mitigated']) {
      await request(app).patch(`/api/incidents/${id}/status`).send({ to, note: 'swapped pack' });
    }

    const res = await request(app).get(`/api/incidents/${id}`);

    expect(res.body.data.liveRadius).toBeNull();
    expect(res.body.data.blastRadius.affectedEquipment.length).toBeGreaterThan(0);
  });
});
