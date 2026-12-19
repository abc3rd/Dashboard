// Digital Goods API + Payment Request adapter for Google Play Billing inside TWA (Variant B).
// Strictly gated behind VITE_ENABLE_PLAY_BILLING === 'true' AND Android TWA detection.
// In Variant A (Reader-Account / No In-App Purchase), this module is never invoked.

import { isAndroidTWA } from './platform';

const PLAY_BILLING_METHOD = 'https://play.google.com/billing';

export function isPlayBillingEnabled() {
  return (
    import.meta.env.VITE_ENABLE_PLAY_BILLING === 'true' &&
    isAndroidTWA() &&
    typeof window !== 'undefined' &&
    typeof window.getDigitalGoodsService === 'function'
  );
}

export async function getPlaySkuDetails(skuIds) {
  if (!isPlayBillingEnabled()) return [];
  const service = await window.getDigitalGoodsService(PLAY_BILLING_METHOD);
  if (!service) return [];
  return service.getDetails(skuIds);
}

export async function launchPlaySubscriptionPurchase(skuId) {
  if (!isPlayBillingEnabled()) {
    throw new Error('Google Play Billing is not enabled in this build.');
  }
  const paymentMethods = [
    {
      supportedMethods: PLAY_BILLING_METHOD,
      data: { sku: skuId },
    },
  ];
  const paymentDetails = {
    total: { label: 'Omega Access', amount: { currency: 'USD', value: '0.00' } },
  };
  const request = new PaymentRequest(paymentMethods, paymentDetails);
  const response = await request.show();
  const { purchaseToken } = response.details || {};
  await response.complete('success');
  return { skuId, purchaseToken };
}
