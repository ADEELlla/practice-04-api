process.env.NODE_ENV = 'test';

const { test: base, expect } = require('@playwright/test');
const { sequelize, User, Category, Product, Order, OrderItem } = require('../../src/models');
const app = require('../../src/app');

// Сервер и модели работают в одном процессе с одной тестовой БД.
const test = base.extend({
  apiServer: [async ({}, use) => {
    await sequelize.authenticate();
    const server = await new Promise((resolve, reject) => {
      const httpServer = app.listen(0, '127.0.0.1', () => resolve(httpServer));
      httpServer.once('error', reject);
    });

    try {
      await use('http://127.0.0.1:' + server.address().port);
    } finally {
      try {
        await new Promise((resolve, reject) => {
          server.close(error => error ? reject(error) : resolve());
        });
      } finally {
        await sequelize.close();
      }
    }
  }, { scope: 'worker' }],

  request: async ({ playwright, apiServer }, use) => {
    // Каждый тест начинает работу с чистой БД.
    await sequelize.sync({ force: true });
    const context = await playwright.request.newContext({ baseURL: apiServer });
    try {
      await use(context);
    } finally {
      await context.dispose();
    }
  }
});


const createUser = (fields = {}) =>
  User.create({ name: 'Иван', email: 'ivan@example.com', ...fields });

const createCategory = (fields = {}) =>
  Category.create({ name: 'Книги', slug: 'books', ...fields });

const createProduct = (categoryId, fields = {}) =>
  Product.create({
    name: 'Книга', sku: 'BOOK-1', price: 500, stock: 10,
    categoryId, ...fields
  });

const createOrder = (userId, fields = {}) => Order.create({ userId, ...fields });

const createItem = (orderId, productId, fields = {}) =>
  OrderItem.create({ orderId, productId, quantity: 2, unitPrice: 500, ...fields });

module.exports = {
  test, expect, User, Category, Product, Order, OrderItem,
  createUser, createCategory, createProduct, createOrder, createItem
};
