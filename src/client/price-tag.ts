// Precio de cada joya con el cupón de la clienta: el original tachado y lo que pagaría.
// Solo cambia lo que se ve: la bolsa guarda el precio original y descuenta una vez, en el total.
import { discountedPrice } from '../lib/utils/coupons';
import { currentDiscount, formatMoney } from './cart';
import { COUPON_EVENT } from './coupon';

/** Pinta los precios marcados con `data-price-tag`. Hay que llamarla al crear precios nuevos con JS. */
export function paintPrices(root: ParentNode = document) {
  const percent = currentDiscount()?.percent;
  root.querySelectorAll<HTMLElement>('[data-price-tag]').forEach((el) => {
    const price = Number(el.dataset.priceTag);
    el.classList.toggle('is-discounted', Boolean(percent));
    if (percent)
      el.innerHTML =
        `<s><span class="visually-hidden">Precio original: </span>${formatMoney(price)}</s> ` +
        `<strong><span class="visually-hidden">Con tu cupón: </span>${formatMoney(discountedPrice(price, percent))}</strong> ` +
        `<span class="price-tag__off">-${percent}%</span>`;
    else el.textContent = formatMoney(price);
  });
}

window.addEventListener(COUPON_EVENT, () => paintPrices());
