import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('totalLater() with delay()', () => {
  it('adds up the cart', async () => {
    const cart = TestBed.inject(CartService);
    cart.totalLater([250, 400, 1000]).subscribe((total) => {
      expect(total).toBe(1650);
    });
  });
});
