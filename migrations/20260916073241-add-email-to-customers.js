'use strict';
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Customers', 'email', {
      type: Sequelize.STRING,
      allowNull: true 
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('Customers', 'email');
  }
};