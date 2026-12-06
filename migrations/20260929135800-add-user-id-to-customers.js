'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Customers', 'userId', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: {
        model: 'Users',
        key: 'id'
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    });
    await queryInterface.addIndex('Customers', ['userId'], {
      unique: true,
      name: 'customers_user_id_unique'
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('Customers', 'customers_user_id_unique');
    await queryInterface.removeColumn('Customers', 'userId');
  }
};
