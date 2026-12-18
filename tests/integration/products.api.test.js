const { test, expect, Product, createCategory, createProduct } = require('./api.helpers');

test('GET /api/products?active=false — только неактивные товары', async ({ request }) => {
  const category = await createCategory();
  await createProduct(category.id, { active: true });
  const hidden = await createProduct(category.id, { sku: 'BOOK-2', active: false });

  const response = await request.get('/api/products?active=false');
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  expect(body.data).toHaveLength(1);
  expect(body.data[0]).toMatchObject({ id: hidden.id, active: false });
});

test('GET /api/products?category=books — товары выбранной категории', async ({ request }) => {
  const books = await createCategory();
  const electronics = await createCategory({ name: 'Электроника', slug: 'electronics' });
  const book1 = await createProduct(books.id);
  const book2 = await createProduct(books.id, { sku: 'BOOK-2' });
  await createProduct(electronics.id, { sku: 'PHONE-1', name: 'Телефон' });

  const response = await request.get('/api/products?category=books');
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  expect(body.data).toHaveLength(2);
  expect(body.data.map(product => product.id).sort((a, b) => a - b)).toEqual([book1.id, book2.id]);
  for (const product of body.data) {
    expect(product.category).toMatchObject({ id: books.id, slug: 'books', name: 'Книги' });
  }
});

test('GET /api/products/:id — возвращает вложенную категорию', async ({ request }) => {
  const category = await createCategory();
  const product = await createProduct(category.id);

  const response = await request.get('/api/products/' + product.id);
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({
    success: true,
    data: { id: product.id, category: { name: 'Книги', slug: 'books' } }
  });
});

test('GET /api/products/:id — несуществующий товар возвращает 404', async ({ request }) => {
  const response = await request.get('/api/products/99999');
  expect(response.status()).toBe(404);
  expect(await response.json()).toMatchObject({ success: false });
});

test('POST /api/products — дубликат SKU возвращает 409', async ({ request }) => {
  const category = await createCategory();
  await createProduct(category.id);

  const response = await request.post('/api/products', {
    data: { name: 'Другая книга', sku: 'BOOK-1', price: 600, stock: 5, categoryId: category.id }
  });
  expect(response.status()).toBe(409);
  expect(await response.json()).toMatchObject({ success: false, error: 'SKU already exists' });
  expect(await Product.count()).toBe(1);
});
