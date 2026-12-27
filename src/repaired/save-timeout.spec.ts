import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('save() checked with setTimeout(), repaired', () => {
  it('marks the cart as saved', async () => {
    const cart = TestBed.inject(CartService);
    cart.save('c-42');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(cart.status).toBe('saved');
  });
});
