process.env.NODE_ENV = 'test';

const { sequelize, User, Category, Product, Order, OrderItem } = require('../src/models');

beforeAll(async () => {
  await sequelize.authenticate();
});

beforeEach(async () => {
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

const createUser = (email = 'ivan@example.com') =>
  User.create({ name: 'Иван', email });

const createCategory = (name = 'Книги', slug = 'books') =>
  Category.create({ name, slug });

const createProduct = (categoryId, fields = {}) =>
  Product.create({
    name: 'Книга',
    sku: 'BOOK-1',
    price: 500,
    stock: 10,
    categoryId,
    ...fields
  });

const createOrder = (userId) => Order.create({ userId });

const createItem = (orderId, productId, fields = {}) =>
  OrderItem.create({ orderId, productId, quantity: 2, unitPrice: 500, ...fields });

describe('Уровень 1. Ограничения моделей', () => {
  test('1. Создание пользователя и роль по умолчанию', async () => {
    const user = await createUser();
    expect(user.id).toBeDefined();
    expect(user.role).toBe('customer');
    expect((await User.findByPk(user.id)).email).toBe('ivan@example.com');
  });

  test('2. Невалидный email отклоняется', async () => {
    await expect(createUser('invalid-email'))
      .rejects.toMatchObject({ name: 'SequelizeValidationError' });
  });

  test('3. Дублирующийся email отклоняется', async () => {
    await createUser();
    await expect(createUser())
      .rejects.toMatchObject({ name: 'SequelizeUniqueConstraintError' });
    expect(await User.count()).toBe(1);
  });

  test('4. Создание категории и уникальность slug и name', async () => {
    const category = await createCategory();
    expect(category.id).toBeDefined();
    expect(category.slug).toBe('books');

    await expect(createCategory('Учебники', 'books'))
      .rejects.toMatchObject({ name: 'SequelizeUniqueConstraintError' });

    await expect(createCategory('Книги', 'textbooks'))
      .rejects.toMatchObject({ name: 'SequelizeUniqueConstraintError' });

    expect(await Category.count()).toBe(1);
  });

  test('5. Отрицательная цена отклоняется', async () => {
    const category = await createCategory();
    await expect(createProduct(category.id, { price: -10 }))
      .rejects.toMatchObject({ name: 'SequelizeValidationError' });
  });

  test('6. Отрицательный stock отклоняется', async () => {
    const category = await createCategory();
    await expect(createProduct(category.id, { stock: -5 }))
      .rejects.toMatchObject({ name: 'SequelizeValidationError' });
  });

  test('7. Продукт связан с существующей категорией', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);
    expect(product.categoryId).toBe(category.id);

    const saved = await Product.findByPk(product.id);
    expect(saved.categoryId).toBe(category.id);
  });

  test('8. Несуществующий categoryId отклоняется', async () => {
    await expect(createProduct(9999))
      .rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });
  });

  test('9. OrderItem с quantity = 0 отклоняется', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);

    await expect(createItem(order.id, product.id, { quantity: 0 }))
      .rejects.toMatchObject({ name: 'SequelizeValidationError' });
  });

  test('10. Несуществующий productId отклоняется', async () => {
    const user = await createUser();
    const order = await createOrder(user.id);

    await expect(createItem(order.id, 9999))
      .rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });
  });
});

describe('Уровень 2. Каскады (CASCADE)', () => {
  test('11. Удаление пользователя удаляет его заказы', async () => {
    const user = await createUser();
    await createOrder(user.id);
    await createOrder(user.id);

    expect(await Order.count({ where: { userId: user.id } })).toBe(2);
    await user.destroy();
    expect(await Order.count({ where: { userId: user.id } })).toBe(0);
  });

  test('12. Удаление пользователя удаляет заказы и позиции', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);
    await createItem(order.id, product.id);

    expect(await Order.count()).toBe(1);
    expect(await OrderItem.count()).toBe(1);
    await user.destroy();

    expect(await Order.count()).toBe(0);
    expect(await OrderItem.count()).toBe(0);
  });

  test('13. Удаление заказа удаляет только его позиции', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);
    const otherOrder = await createOrder(user.id);

    for (let i = 0; i < 3; i++) {
      await createItem(order.id, product.id);
    }
    await createItem(otherOrder.id, product.id);

    expect(await OrderItem.count({ where: { orderId: order.id } })).toBe(3);
    await order.destroy();
    expect(await OrderItem.count({ where: { orderId: order.id } })).toBe(0);
    expect(await OrderItem.count({ where: { orderId: otherOrder.id } })).toBe(1);
  });

  test('14. Удаление пользователя не удаляет товары и категории', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);
    await createItem(order.id, product.id);

    const productsBefore = await Product.count();
    const categoriesBefore = await Category.count();
    expect(productsBefore).toBe(1);
    expect(categoriesBefore).toBe(1);

    await user.destroy();
    expect(await Product.count()).toBe(productsBefore);
    expect(await Category.count()).toBe(categoriesBefore);
  });

  test('15. Удаление заказа не затрагивает другого пользователя', async () => {
    const user1 = await createUser();
    const user2 = await createUser('petr@example.com');
    const order1 = await createOrder(user1.id);
    const order2 = await createOrder(user2.id);

    await order1.destroy();
    expect(await Order.findByPk(order1.id)).toBeNull();
    expect(await Order.count({ where: { userId: user2.id } })).toBe(1);
    expect((await Order.findByPk(order2.id)).userId).toBe(user2.id);
  });
});

describe('Уровень 3. Ограничения RESTRICT', () => {
  test('16. Нельзя удалить категорию с товарами', async () => {
    const category = await createCategory();
    await createProduct(category.id);

    await expect(category.destroy())
      .rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });
    expect(await Category.count()).toBe(1);
  });

  test('17. Можно удалить категорию после удаления товаров', async () => {
    const category = await createCategory();
    await createProduct(category.id);
    await createProduct(category.id, { sku: 'BOOK-2' });

    await Product.destroy({ where: { categoryId: category.id } });
    await category.destroy();
    expect(await Product.count()).toBe(0);
    expect(await Category.count()).toBe(0);
  });

  test('18. Нельзя удалить товар, который есть в заказе', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);
    await createItem(order.id, product.id);

    await expect(product.destroy())
      .rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });
    expect(await Product.count()).toBe(1);
    expect(await OrderItem.count()).toBe(1);
  });

  test('19. Можно удалить товар, которого нет в заказах', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);

    await product.destroy();
    expect(await Product.count()).toBe(0);
  });

  test('20. Удаление заказа снимает RESTRICT с товара', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);
    await createItem(order.id, product.id);

    await expect(product.destroy())
      .rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });
    await order.destroy();
    expect(await OrderItem.count({ where: { orderId: order.id } })).toBe(0);
    await product.destroy();
    expect(await Product.count()).toBe(0);
  });
});

describe('Уровень 4. Ассоциации и агрегаты', () => {
  test('21. Order.findAll возвращает позиции и товары', async () => {
    const user = await createUser();
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order = await createOrder(user.id);
    await createItem(order.id, product.id, { quantity: 3 });

    const orders = await Order.findAll({
      where: { id: order.id },
      include: [{ model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] }]
    });

    expect(orders).toHaveLength(1);
    expect(orders[0].items).toHaveLength(1);
    expect(orders[0].items[0].product.name).toBe('Книга');
    expect(orders[0].items[0].quantity).toBe(3);
  });

  test('22. User.findByPk возвращает его заказы и позиции', async () => {
    const user = await createUser();
    const otherUser = await createUser('other@example.com');
    const category = await createCategory();
    const product = await createProduct(category.id);
    const order1 = await createOrder(user.id);
    const order2 = await createOrder(user.id);
    await createOrder(otherUser.id);
    await createItem(order1.id, product.id);
    await createItem(order2.id, product.id);

    const result = await User.findByPk(user.id, {
      include: [{ model: Order, as: 'orders', include: [{ model: OrderItem, as: 'items' }] }],
      order: [[{ model: Order, as: 'orders' }, 'id', 'ASC']]
    });

    expect(result.orders).toHaveLength(2);
    expect(result.orders[0].id).toBe(order1.id);
    expect(result.orders[0].items).toHaveLength(1);
    expect(result.orders[0].items[0].productId).toBe(product.id);
    expect(result.orders[1].items).toHaveLength(1);
  });

  test('23. Product.findAll фильтрует товары по slug категории', async () => {
    const books = await createCategory();
    const electronics = await createCategory('Электроника', 'electronics');
    const book1 = await createProduct(books.id);
    const book2 = await createProduct(books.id, { sku: 'BOOK-2' });
    await createProduct(electronics.id, { name: 'Телефон', sku: 'PHONE-1' });

    const products = await Product.findAll({
      include: [{ model: Category, as: 'category', where: { slug: 'books' } }],
      order: [['id', 'ASC']]
    });

    expect(products).toHaveLength(2);
    expect(products.map(product => product.id)).toEqual([book1.id, book2.id]);
    expect(products.every(product => product.category.slug === 'books')).toBe(true);
  });

  test('24. Product.findAll возвращает только неактивные товары', async () => {
    const category = await createCategory();
    await createProduct(category.id, { active: true });
    const inactive1 = await createProduct(category.id, { sku: 'BOOK-2', active: false });
    const inactive2 = await createProduct(category.id, { sku: 'BOOK-3', active: false });

    const products = await Product.findAll({
      where: { active: false },
      order: [['id', 'ASC']]
    });

    expect(products).toHaveLength(2);
    expect(products.map(product => product.id)).toEqual([inactive1.id, inactive2.id]);
    expect(products.every(product => product.active === false)).toBe(true);
  });
});
