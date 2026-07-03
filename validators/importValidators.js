const { z } = require("zod");

const userRow = z.object({
  name: z.string().trim().min(1, "name is required"),
  email: z.string().trim().email("invalid email"),
});

const locationRow = z.object({
  email: z.string().trim().email("invalid email"),
  address: z.string().trim().min(1, "address is required"),
  city: z.string().trim().min(1, "city is required"),
  country: z.string().trim().min(1, "country is required"),
});

module.exports = { userRow, locationRow };
