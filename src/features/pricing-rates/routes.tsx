import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { RateCardPage, RateCardsPage } from './RateCardPages';
import { RateLookupPage } from './RateLookupPage';

/** Live (API) pricing: rate cards, price lists, rate lookup (M031, M032, D8, D9). */
export function pricingRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'pricing/lookup', component: RateLookupPage }),
    createRoute({ getParentRoute: () => parent, path: 'pricing/$kind', component: RateCardsPage }),
    createRoute({ getParentRoute: () => parent, path: 'pricing/$kind/$id', component: RateCardPage }),
  ];
}
