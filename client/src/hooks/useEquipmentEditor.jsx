import { useState } from 'react';
import { removeEquipment } from '../equipmentOps.js';
import SwapFixtureModal from '../components/SwapFixtureModal.jsx';
import EquipmentModal from '../components/EquipmentModal.jsx';

// Shared by the Rig and Stage pages: add, edit and remove kit, then refresh the page's data.
export function useEquipmentEditor({ show, equipment, refetch, select }) {
  const [editing, setEditing] = useState(null); // null | 'new' | an equipment item
  const [swapping, setSwapping] = useState(null); // null | 'pick' | the fixture to swap out

  const modal = editing ? (
    <EquipmentModal
      show={show}
      item={editing === 'new' ? null : editing}
      equipment={equipment}
      onClose={() => setEditing(null)}
      onSaved={(saved) => {
        setEditing(null);
        select(saved._id);
        refetch();
      }}
    />
  ) : swapping ? (
    <SwapFixtureModal
      show={show}
      equipment={equipment}
      fixture={swapping === 'pick' ? null : swapping}
      onClose={() => setSwapping(null)}
      onDone={(to) => {
        setSwapping(null);
        if (to) select(to);
        refetch();
      }}
    />
  ) : null;

  return {
    modal,
    openAdd: () => setEditing('new'),
    openEdit: (item) => setEditing(item),
    remove: async (item) => {
      await removeEquipment(item, equipment);
      select(null);
      refetch();
    },
    openSwap: (item) => setSwapping(item || 'pick'),
  };
}
