import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('total() with of()', () => {
  it('adds up the cart', (done: DoneFn) => {
    const cart = TestBed.inject(CartService);
    cart.total([250, 400, 1000]).subscribe((total) => {
      expect(total).toBe(1650);
      done();
    });
  });
});
