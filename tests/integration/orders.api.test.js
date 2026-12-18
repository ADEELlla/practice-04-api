const {
  test, expect, Product, Order, OrderItem,
  createUser, createCategory, createProduct, createOrder, createItem
} = require('./api.helpers');

test('POST /api/orders — создаёт заказ, считает сумму и уменьшает stock', async ({ request }) => {
  const user = await createUser();
  const category = await createCategory();
  const product = await createProduct(category.id, { price: 500, stock: 10 });

  const response = await request.post('/api/orders', {
    data: { userId: user.id, items: [{ productId: product.id, quantity: 3 }] }
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body).toMatchObject({ success: true, data: { status: 'pending', userId: user.id } });
  expect(Number(body.data.totalAmount)).toBe(1500);
  expect(body.data.items).toHaveLength(1);
  expect(body.data.items[0]).toMatchObject({ productId: product.id, quantity: 3 });
  expect(Number(body.data.items[0].unitPrice)).toBe(500);
  expect((await Product.findByPk(product.id)).stock).toBe(7);
});

test('POST /api/orders — несуществующий userId возвращает 400', async ({ request }) => {
  const category = await createCategory();
  const product = await createProduct(category.id);

  const response = await request.post('/api/orders', {
    data: { userId: 99999, items: [{ productId: product.id, quantity: 1 }] }
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ success: false });
  expect(await Order.count()).toBe(0);
  expect(await OrderItem.count()).toBe(0);
});

test('POST /api/orders — несуществующий второй товар откатывает транзакцию', async ({ request }) => {
  const user = await createUser();
  const category = await createCategory();
  const product = await createProduct(category.id);

  const response = await request.post('/api/orders', {
    data: {
      userId: user.id,
      items: [{ productId: product.id, quantity: 3 }, { productId: 99999, quantity: 1 }]
    }
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ success: false });
  expect(await Order.count()).toBe(0);
  expect(await OrderItem.count()).toBe(0);
  expect((await Product.findByPk(product.id)).stock).toBe(10);
});

test('GET /api/orders/:id — возвращает пользователя, позиции и товары', async ({ request }) => {
  const user = await createUser();
  const category = await createCategory();
  const product = await createProduct(category.id);
  const order = await createOrder(user.id);
  await createItem(order.id, product.id);

  const response = await request.get('/api/orders/' + order.id);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({
    success: true,
    data: { id: order.id, user: { email: user.email } }
  });
  expect(body.data.items).toHaveLength(1);
  expect(body.data.items[0].product).toMatchObject({ sku: product.sku, name: product.name });
});

test('DELETE /api/orders/:id — удаляет заказ и позиции, но не товар', async ({ request }) => {
  const user = await createUser();
  const category = await createCategory();
  const product = await createProduct(category.id);
  const order = await createOrder(user.id);
  await createItem(order.id, product.id);

  const response = await request.delete('/api/orders/' + order.id);
  expect(response.status()).toBe(204);
  expect(await Order.count()).toBe(0);
  expect(await OrderItem.count()).toBe(0);
  expect(await Product.count()).toBe(1);
  expect(await Product.findByPk(product.id)).not.toBeNull();
});

test('POST /api/orders — отсутствие userId возвращает 400', async ({ request }) => {
  const category = await createCategory();
  const product = await createProduct(category.id);

  const response = await request.post('/api/orders', {
    data: { items: [{ productId: product.id, quantity: 1 }] }
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ success: false });
  expect(await Order.count()).toBe(0);
});

test('POST /api/orders — недостаточный stock не меняет остаток', async ({ request }) => {
  const user = await createUser();
  const category = await createCategory();
  const product = await createProduct(category.id, { stock: 5 });

  const response = await request.post('/api/orders', {
    data: { userId: user.id, items: [{ productId: product.id, quantity: 10 }] }
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ success: false });
  expect((await Product.findByPk(product.id)).stock).toBe(5);
  expect(await Order.count()).toBe(0);
  expect(await OrderItem.count()).toBe(0);
});
