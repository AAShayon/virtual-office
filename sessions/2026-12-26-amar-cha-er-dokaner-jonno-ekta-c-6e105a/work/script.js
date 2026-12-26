(function () {
  "use strict";

  // একটাই ডেটা সোর্স: মেনু আর মোট দুটোই এখান থেকে আসে
  var ITEMS = [
    { name: "মসলা চা", price: 15 },
    { name: "দুধ চা", price: 25 },
    { name: "লেবু চা", price: 20 },
    { name: "কালো চা", price: 10 }
  ];

  function toBanglaDigits(num) {
    var map = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(num).replace(/[0-9]/g, function (d) {
      return map[Number(d)];
    });
  }

  function renderMenu(items, listEl) {
    listEl.textContent = "";
    items.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "menu-item";

      var nameEl = document.createElement("span");
      nameEl.className = "item-name";
      nameEl.textContent = item.name;

      var priceEl = document.createElement("span");
      priceEl.className = "item-price";
      priceEl.textContent = toBanglaDigits(item.price) + " টাকা";

      li.appendChild(nameEl);
      li.appendChild(priceEl);
      listEl.appendChild(li);
    });
  }

  function sumPrices(items) {
    return items.reduce(function (total, item) {
      return total + item.price;
    }, 0);
  }

  function init() {
    var listEl = document.getElementById("menu");
    var btn = document.getElementById("total-btn");
    var out = document.getElementById("total-out");

    if (!listEl || !btn || !out) {
      return;
    }

    renderMenu(ITEMS, listEl);

    btn.addEventListener("click", function () {
      var total = sumPrices(ITEMS);
      out.textContent = "মোট: " + toBanglaDigits(total) + " টাকা";
      out.hidden = false;
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
