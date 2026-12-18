const PAGE_SIZE = 24;
const categoryNames = {
  vehicle: ['Sports Car', 'Pickup Truck', 'SUV', 'Race Car', 'Vintage Auto', 'Utility Truck'],
  animal: ['Wolf', 'Cat', 'Dog', 'Horse', 'Lion', 'Bear', 'Deer', 'Elephant'],
  house: ['Modern House', 'Village Cottage', 'Cabin', 'Suburban Home', 'Haunted House', 'Mountain Hut'],
  mountain: ['Snow Mountain', 'Rocky Hill', 'Volcano', 'Forest Peak', 'Desert Mountain', 'Alpine Range'],
  tree: ['Pine Tree', 'Oak Tree', 'Forest Fir', 'Palm Tree', 'Dead Tree', 'Garden Tree'],
  teapot: ['Ceramic Teapot', 'Blue Teapot', 'Red Kettle', 'Green Teapot', 'Stoneware Pot', 'Classic Kettle'],
  chair: ['Wood Chair', 'Modern Chair', 'Stool', 'Desk Chair', 'Green Lounge Chair', 'Dining Seat'],
};

const colors = ['#b6f26e', '#e88356', '#77a9b7', '#c8a56a', '#d4d8cf', '#9b7fc4'];
const categories = Object.keys(categoryNames);
const catalog = Array.from({ length: 10000 }, (_, index) => {
  const category = categories[index % categories.length];
  const names = categoryNames[category];
  const name = names[Math.floor(index / categories.length) % names.length];
  const variant = (Math.floor(index / (categories.length * names.length)) % 100) + 1;
  return {
    id: index + 1,
    category,
    name: `${name} ${String(variant).padStart(3, '0')}`,
    prompt: `${name.toLowerCase()} model ${variant}, clean geometry, detailed local 3D preview`,
  };
});

let page = 1;
let filtered = catalog;

const grid = document.querySelector('#model-card-grid');
const search = document.querySelector('#library-search');
const category = document.querySelector('#library-category');
const count = document.querySelector('#library-count');
const pageLabel = document.querySelector('#library-page');
const prev = document.querySelector('#library-prev');
const next = document.querySelector('#library-next');

function applyFilters() {
  const query = search.value.trim().toLowerCase();
  const selected = category.value;
  filtered = catalog.filter((item) =>
    (selected === 'all' || item.category === selected) &&
    (!query || item.name.toLowerCase().includes(query) || item.category.includes(query))
  );
  page = 1;
  render();
}

function openModel(item) {
  sessionStorage.setItem('virtucraft-procedural-prompt', item.prompt);
  window.location.assign('/editor-preview?mode=procedural');
}

function render() {
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  page = Math.min(page, pages);
  const start = (page - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);
  grid.replaceChildren();
  visible.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'model-card';
    card.innerHTML = `
      <button type="button" class="model-card-preview" aria-label="Open ${item.name}">
        <span class="model-card-orbit"></span>
        <span class="model-card-cube"></span>
      </button>
      <div class="model-card-meta"><span>${item.category.toUpperCase()}</span><strong>#${item.id}</strong></div>
      <h2>${item.name}</h2>
      <button type="button" class="model-card-open">Open in 3D editor <span>↗</span></button>
    `;
    const preview = card.querySelector('.model-card-preview');
    const open = card.querySelector('.model-card-open');
    preview.style.setProperty('--model-color', colors[(item.id - 1) % colors.length]);
    preview.addEventListener('click', () => openModel(item));
    open.addEventListener('click', () => openModel(item));
    grid.append(card);
  });
  count.textContent = `${filtered.length.toLocaleString()} MODELS`;
  pageLabel.textContent = `Page ${page} / ${pages.toLocaleString()}`;
  prev.disabled = page === 1;
  next.disabled = page === pages;
}

search.addEventListener('input', applyFilters);
category.addEventListener('change', applyFilters);
prev.addEventListener('click', () => { page -= 1; render(); });
next.addEventListener('click', () => { page += 1; render(); });
render();
