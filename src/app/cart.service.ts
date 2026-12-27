import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, delay, map, of } from 'rxjs';

// Broken on purpose, twice: sum() drops the last price, and save() never
// finishes. scripts/cart.service.fixed.ts is the working version; check.mjs
// swaps it in to prove the repaired specs pass on working code.
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);

  readonly saved$ = new Subject<string>();
  status: 'idle' | 'saving' | 'saved' = 'idle';

  // Answers on the spot: of() emits inside subscribe().
  total(prices: number[]): Observable<number> {
    return of(sum(prices));
  }

  // Answers a moment later, like a debounced or slow source.
  totalLater(prices: number[]): Observable<number> {
    return of(sum(prices)).pipe(delay(20));
  }

  // Answers when the test flushes Angular's fake HTTP backend.
  totalFromServer(cartId: string): Observable<number> {
    return this.http
      .get<{ prices: number[] }>(`/api/carts/${cartId}`)
      .pipe(map((cart) => sum(cart.prices)));
  }

  // Should set 'saved' and announce the id on saved$ after 20 ms.
  save(cartId: string): void {
    this.status = 'saving';
    setTimeout(() => {
      // Bug: the status stays 'saving' and saved$ never emits cartId.
    }, 20);
  }
}

// Prices are in cents. Bug: slice(0, -1) drops the last one.
function sum(prices: number[]): number {
  return prices.slice(0, -1).reduce((a, b) => a + b, 0);
}
