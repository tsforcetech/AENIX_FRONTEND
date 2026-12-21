import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { RateCardPage, RateCardsPage } from './RateCardPages';
import { RateLookupPage } from './RateLookupPage';
import { OverridesPage } from './OverridesPage';

/** Live (API) pricing: rate cards, price lists, rate lookup (M031, M032, D8, D9). */
export function pricingRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'pricing/lookup', component: RateLookupPage }),
    // BE-153: price override approvals (static path wins over pricing/$kind).
    createRoute({ getParentRoute: () => parent, path: 'pricing/overrides', component: OverridesPage }),
    createRoute({ getParentRoute: () => parent, path: 'pricing/$kind', component: RateCardsPage }),
    createRoute({ getParentRoute: () => parent, path: 'pricing/$kind/$id', component: RateCardPage }),
  ];
}
