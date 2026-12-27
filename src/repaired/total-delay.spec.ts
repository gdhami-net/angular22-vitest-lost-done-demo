import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../app/cart.service';

describe('totalLater() with delay(), repaired', () => {
  it('adds up the cart', async () => {
    const cart = TestBed.inject(CartService);
    const total = await firstValueFrom(cart.totalLater([250, 400, 1000]));
    expect(total).toBe(1650);
  });
});
