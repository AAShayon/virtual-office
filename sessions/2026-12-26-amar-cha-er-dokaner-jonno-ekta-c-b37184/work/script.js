"use strict";

const teas = [
  { id: "dudh-cha", name: "দুধ চা", price: 30 },
  { id: "lal-cha", name: "লাল চা", price: 20 },
  { id: "malta-cha", name: "মাল্টা চা", price: 40 },
  { id: "mosla-cha", name: "মসলা চা", price: 35 }
];

const MIN_QTY = 0;

const state = {};
teas.forEach(function (tea) {
  state[tea.id] = 1;
});

const menuEl = document.getElementById("menu");
const totalBtn = document.getElementById("total-btn");
const totalEl = document.getElementById("total");

function renderMenu() {
  menuEl.textContent = "";
  teas.forEach(function (tea) {
    const card = document.createElement("article");
    card.className = "tea-card";
    card.dataset.id = tea.id;

    const nameEl = document.createElement("h2");
    nameEl.className = "tea-name";
    nameEl.textContent = tea.name;

    const priceEl = document.createElement("p");
    priceEl.className = "tea-price";
    priceEl.textContent = "৳" + tea.price;

    const controls = document.createElement("div");
    controls.className = "qty-controls";

    const minusBtn = document.createElement("button");
    minusBtn.type = "button";
    minusBtn.className = "qty-btn qty-minus";
    minusBtn.textContent = "−";
    minusBtn.setAttribute("aria-label", tea.name + " কম করুন");

    const qtyEl = document.createElement("span");
    qtyEl.className = "qty-value";
    qtyEl.textContent = String(state[tea.id]);
    qtyEl.setAttribute("aria-live", "polite");

    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "qty-btn qty-plus";
    plusBtn.textContent = "+";
    plusBtn.setAttribute("aria-label", tea.name + " বাড়ান");

    minusBtn.addEventListener("click", function () {
      if (state[tea.id] > MIN_QTY) {
        state[tea.id] -= 1;
        qtyEl.textContent = String(state[tea.id]);
      }
    });

    plusBtn.addEventListener("click", function () {
      state[tea.id] += 1;
      qtyEl.textContent = String(state[tea.id]);
    });

    controls.appendChild(minusBtn);
    controls.appendChild(qtyEl);
    controls.appendChild(plusBtn);

    card.appendChild(nameEl);
    card.appendChild(priceEl);
    card.appendChild(controls);
    menuEl.appendChild(card);
  });
}

function calculateTotal(qtyState) {
  return teas.reduce(function (sum, tea) {
    const qty = qtyState[tea.id] || 0;
    if (qty > 0) {
      sum += tea.price * qty;
    }
    return sum;
  }, 0);
}

function updateTotal() {
  totalEl.textContent = "মোট: ৳" + calculateTotal(state);
}

renderMenu();

totalBtn.addEventListener("click", updateTotal);
