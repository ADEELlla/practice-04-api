const { test, expect, Category, createCategory, createProduct } = require('./api.helpers');

test('POST /api/categories — создаёт категорию с кодом 201', async ({ request }) => {
  const response = await request.post('/api/categories', {
    data: { name: 'Книги', slug: 'books' }
  });
  expect(response.status()).toBe(201);
  expect(await response.json()).toMatchObject({
    success: true,
    data: { id: expect.any(Number), name: 'Книги', slug: 'books' }
  });
});

test('POST /api/categories — дубликат slug возвращает 409', async ({ request }) => {
  await createCategory();

  const response = await request.post('/api/categories', {
    data: { name: 'Учебники', slug: 'books' }
  });
  expect(response.status()).toBe(409);
  expect(await response.json()).toMatchObject({ success: false });
  expect(await Category.count()).toBe(1);
});

test('DELETE /api/categories/:id — несуществующая категория возвращает 404', async ({ request }) => {
  const response = await request.delete('/api/categories/99999');
  expect(response.status()).toBe(404);
  expect(await response.json()).toMatchObject({ success: false });
});

test('DELETE /api/categories/:id — категория с товарами возвращает 409', async ({ request }) => {
  const category = await createCategory();
  await createProduct(category.id);

  const response = await request.delete('/api/categories/' + category.id);
  expect(response.status()).toBe(409);
  expect(await response.json()).toMatchObject({ success: false, error: 'Category has products' });
  expect(await Category.findByPk(category.id)).not.toBeNull();
});
