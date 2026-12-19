// validate({ body, params, query }) builds middleware that parses each part of
// the request with its Zod schema. Parsed (clean, coerced, stripped) values
// replace the originals, so controllers only ever see valid input.
// A ZodError is passed to next() and formatted by errorHandler.
const validate = (schemas) => (req, res, next) => {
  try {
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) req[part] = schemas[part].parse(req[part]);
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = validate;
