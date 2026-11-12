import assert from 'node:assert/strict';
import { parseArticleRecipe } from '../src/services/articleRecipeParser';

const url = 'https://example.com/recipe';
const html = `
<html><head>
  <meta property="og:description" content="A description">
  <meta property="og:image" content="/image.jpg">
</head><body>
  <h1>Test recipe</h1>
  <h2>Het recept!</h2>
  <h3>Dit heb je nodig</h3>
  <p><strong>Basis:</strong> Refer to another recipe.<br>Some additional explanation.</p>
  <p><strong>Vulling:</strong> 100 gram fruit<br> 20 gram suiker<br> 1 theelepel sap</p>
  <p><strong>Nog meer nodig:</strong> steelpan<br> lepel</p>
  <h3>Zo maak je het!</h3>
  <p>Mix the ingredients.</p>
  <p>Heat the mixture.</p>
  <p><em>*An optional note.</em></p>
  <p>Unrelated article text.</p>
  <h2>More information</h2>
</body></html>`;

const recipe = parseArticleRecipe(html, url);
assert.equal(recipe.name, 'Test recipe');
assert.equal(recipe.url, url);
assert.equal(recipe.description, 'A description');
assert.deepEqual(recipe.images, ['https://example.com/image.jpg']);
assert.deepEqual(recipe.recipeIngredient, ['100 gram fruit', '20 gram suiker', '1 theelepel sap']);
assert.deepEqual(recipe.recipeInstructions?.map(step => step.text), ['Mix the ingredients.', 'Heat the mixture.']);
assert.throws(() => parseArticleRecipe('<h1>Not a recipe</h1>', url), /Unable to extract/);
console.log('Article recipe parser tests passed');
