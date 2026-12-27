import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('saved$ checked in subscribe()', () => {
  it('announces the saved cart', (done: DoneFn) => {
    const cart = TestBed.inject(CartService);
    cart.saved$.subscribe((id) => {
      expect(id).toBe('c-42');
      done();
    });
    cart.save('c-42');
  });
});
