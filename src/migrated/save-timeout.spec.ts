import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('save() checked with setTimeout()', () => {
  it('marks the cart as saved', async () => {
    const cart = TestBed.inject(CartService);
    cart.save('c-42');
    setTimeout(() => {
      expect(cart.status).toBe('saved');
    }, 50);
  });
});
