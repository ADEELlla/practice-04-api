const { test, expect, User, createUser, createCategory, createProduct, createOrder, createItem } = require('./api.helpers');

test('POST /api/users — роль customer по умолчанию', async ({ request }) => {
  const response = await request.post('/api/users', {
    data: { name: 'Иван', email: 'ivan@example.com' }
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body).toMatchObject({
    success: true,
    data: { id: expect.any(Number), name: 'Иван', email: 'ivan@example.com', role: 'customer' }
  });
});

test('POST /api/users — сохраняет роль admin', async ({ request }) => {
  const response = await request.post('/api/users', {
    data: { name: 'Администратор', email: 'admin@example.com', role: 'admin' }
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body).toMatchObject({ success: true, data: { role: 'admin' } });
  expect((await User.findByPk(body.data.id)).role).toBe('admin');
});

test('GET /api/users/:id — возвращает заказы и позиции', async ({ request }) => {
  const user = await createUser();
  const category = await createCategory();
  const product = await createProduct(category.id);
  const order = await createOrder(user.id);
  await createItem(order.id, product.id, { quantity: 3 });

  const response = await request.get('/api/users/' + user.id);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({ success: true, data: { id: user.id, email: user.email } });
  expect(body.data.orders).toHaveLength(1);
  expect(body.data.orders[0].id).toBe(order.id);
  expect(body.data.orders[0].items).toHaveLength(1);
  expect(body.data.orders[0].items[0]).toMatchObject({ productId: product.id, quantity: 3 });
});

test('GET /api/users/:id — несуществующий id возвращает 404', async ({ request }) => {
  const response = await request.get('/api/users/99999');
  expect(response.status()).toBe(404);
  expect(await response.json()).toMatchObject({ success: false });
});

test('DELETE /api/users/:id — возвращает 204 и удаляет пользователя', async ({ request }) => {
  const user = await createUser();

  const response = await request.delete('/api/users/' + user.id);
  expect(response.status()).toBe(204);
  expect(await User.findByPk(user.id)).toBeNull();
});
