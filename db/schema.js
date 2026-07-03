const { pgTable, serial, varchar, integer, timestamp } = require("drizzle-orm/pg-core");
const { relations } = require("drizzle-orm");

const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

const locations = pgTable("locations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  address: varchar("address", { length: 500 }).notNull(),
  city: varchar("city", { length: 255 }).notNull(),
  country: varchar("country", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

const userRelations = relations(users, ({ many }) => ({
  locations: many(locations),
}));

const locationRelations = relations(locations, ({ one }) => ({
  user: one(users, {
    fields: [locations.userId],
    references: [users.id],
  }),
}));

module.exports = {
  users,
  locations,
  userRelations,
  locationRelations,
};
