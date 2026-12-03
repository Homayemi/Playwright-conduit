import { test, expect } from '@playwright/test';
import tags from '../test-data/tags.json'



test('has title', async ({ page }) => {
  await page.route('*/**/api/tags', async route => {
    await route.fulfill({
      json: tags
    })
  })

  await page.route('*/**/api/articles*', async route => {
    const response = await route.fetch()
    const responseJSON = await response.json()
    responseJSON.articles[0].title = "this ia oma"
    responseJSON.articles[0].description = "this is a mock description"
    await route.fulfill({
      json: responseJSON
    })
  })

  await page.goto('https://conduit.bondaracademy.com');

  await expect(page.locator('.navbar-brand')).toHaveText(/conduit/);
  await expect(page.locator('.sidebar .tag-pill')).toContainText(['yem', 'playwright']);
  await expect(page.locator('.preview-link h1').first()).toContainText('this ia oma');
  await expect(page.locator('.preview-link p').first()).toContainText('this is a mock description')


});

test('Delete article', async ({ page, request }) => {
  const loginResponse = await request.post('https://conduit-api.bondaracademy.com/api/users/login', {
    data: {
      "user": {
        "email": "yem@gmail.com",
        "password": "password1"
      }
    }
  })
  expect(loginResponse.status()).toEqual(200)
  const responseLoginJSON = await loginResponse.json()
  const token = responseLoginJSON.user.token
  console.log(token)

  const newArticleResponse = await request.post('https://conduit-api.bondaracademy.com/api/articles', {
    data: {
      "article": {
        "title": "okk",
        "description": "yem",
        "body": "gdhvhjdbsjkhbj",
        "tagList": []
      }
    },
    headers: {
      Authorization: `Token ${token}`
    }
  })
  expect(newArticleResponse.status()).toEqual(201);

  await page.goto('conduit.bondaracademy.com');


  await expect(page.locator('.preview-link h1').first()).toContainText('okk')
  await page.getByText('okk').click()
  await page.getByRole('button', {name: 'Delete Article'}).first().click()
  await page.waitForResponse('https://conduit-api.bondaracademy.com/api/articles?limit=10&offset=0')
  await expect(page.locator('.preview-link h1').first()).not.toContainText('okk')

})


test('Create article', async ({ page, request }) => {
  await page.goto('https://conduit.bondaracademy.com');

  await page.getByText('New Article').click()
  await page.getByRole('textbox', { name: 'Article Title' }).fill('learning playwright going well')
  await page.getByRole('textbox', { name: 'What\'s this article about?' }).fill('api automation in playwright')
  await page.getByRole('textbox', { name: 'Write your article (in markdown)' }).fill('automating web applications in playwright')
  await page.getByRole('button', { name: 'Publish Article' }).click()
  const createArticleRespose = await page.waitForResponse('https://conduit-api.bondaracademy.com/api/articles/')
  const articleResposeJSON = await createArticleRespose.json()
  const slugID = articleResposeJSON.article.slug


  await expect(page.locator('.article-page h1').first()).toContainText('learning playwright going well')
  await page.getByText('Home').first().click()
  await expect(page.locator('.article-preview h1').first()).toContainText('learning playwright going well')

  const loginResponse = await request.post('https://conduit-api.bondaracademy.com/api/users/login', {
    data: {
      "user": {
        "email": "yem@gmail.com",
        "password": "password1"
      }
    }
  })
  expect(loginResponse.status()).toEqual(200)
  const responseLoginJSON = await loginResponse.json()
  const token = responseLoginJSON.user.token
  console.log(token)

  const deleteResponse = await request.delete(`https://conduit-api.bondaracademy.com/api/articles/${slugID}`, {
    headers: {
      Authorization: `Token ${token}`
    }
  })
  expect(deleteResponse.status()).toEqual(204)

})