'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert('Customers', [
      {
        name: "Иван Иванов",
        phone: "+37599912345",
        cardNumber: "0001",
        bonusBalance: 150,
        tier: "Silver",
        email: "ivanov@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Анна Смирнова",
        phone: "+375446767678",
        cardNumber: "0002",
        bonusBalance: 500,
        tier: "Gold",
        email: "anna.smirnova@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Петр Васильев",
        phone: "+375291112233",
        cardNumber: "0003",
        bonusBalance: 0,
        tier: "Standard",
        email: null,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Елена Морозова",
        phone: "+375334445566",
        cardNumber: "0004",
        bonusBalance: 1200,
        tier: "Platinum",
        email: "elena.m@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Сергей Козлов",
        phone: "+375447778899",
        cardNumber: "0005",
        bonusBalance: 50,
        tier: "Standard",
        email: "sergey.k@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Ольга Новикова",
        phone: "+375259990011",
        cardNumber: "0006",
        bonusBalance: 320,
        tier: "Silver",
        email: null,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Дмитрий Волков",
        phone: "+375293334455",
        cardNumber: "0007",
        bonusBalance: 850,
        tier: "Gold",
        email: "d.volkov@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Мария Лебедева",
        phone: "+375331234567",
        cardNumber: "0008",
        bonusBalance: 20,
        tier: "Standard",
        email: null,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Алексей Соколов",
        phone: "+375449876543",
        cardNumber: "0009",
        bonusBalance: 2500,
        tier: "Platinum",
        email: "alex.sokolov@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: "Екатерина Кузнецова",
        phone: "+375255556677",
        cardNumber: "0010",
        bonusBalance: 430,
        tier: "Silver",
        email: "katya.k@example.com",
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('Customers', null, {});
  }
};