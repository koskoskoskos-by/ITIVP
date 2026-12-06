'use strict';

const INDEX_NAME = 'customers_card_number_lower_unique';

module.exports = {
  async up(queryInterface) {
    const [duplicates] = await queryInterface.sequelize.query(`
      SELECT LOWER("cardNumber") AS card_number, COUNT(*) AS count
      FROM "Customers"
      WHERE "cardNumber" IS NOT NULL AND "cardNumber" <> ''
      GROUP BY LOWER("cardNumber")
      HAVING COUNT(*) > 1
      LIMIT 1
    `);

    if (duplicates.length > 0) {
      throw new Error(
        'Cannot add unique customer card number index: duplicate card numbers exist (case-insensitive).'
      );
    }

    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX "${INDEX_NAME}"
      ON "Customers" (LOWER("cardNumber"))
      WHERE "cardNumber" IS NOT NULL AND "cardNumber" <> ''
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DROP INDEX IF EXISTS "${INDEX_NAME}"`);
  }
};
