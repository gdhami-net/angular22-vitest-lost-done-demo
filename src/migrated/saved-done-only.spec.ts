import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('saved$ with subscribe(() => done())', () => {
  it('announces the save', (done: DoneFn) => {
    const cart = TestBed.inject(CartService);
    cart.saved$.subscribe(() => done());
    cart.save('c-42');
  });
});
