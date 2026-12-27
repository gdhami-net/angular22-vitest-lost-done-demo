import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, delay, map, of } from 'rxjs';

// The working version of src/app/cart.service.ts. check.mjs copies it over
// the broken one for one run, then puts the broken one back.
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);

  readonly saved$ = new Subject<string>();
  status: 'idle' | 'saving' | 'saved' = 'idle';

  total(prices: number[]): Observable<number> {
    return of(sum(prices));
  }

  totalLater(prices: number[]): Observable<number> {
    return of(sum(prices)).pipe(delay(20));
  }

  totalFromServer(cartId: string): Observable<number> {
    return this.http
      .get<{ prices: number[] }>(`/api/carts/${cartId}`)
      .pipe(map((cart) => sum(cart.prices)));
  }

  save(cartId: string): void {
    this.status = 'saving';
    setTimeout(() => {
      this.status = 'saved';
      this.saved$.next(cartId);
    }, 20);
  }
}

function sum(prices: number[]): number {
  return prices.reduce((a, b) => a + b, 0);
}
