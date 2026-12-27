import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

// The shape suggested in angular/angular-cli#34730: a promise whose
// resolver takes the place of done.
describe('totalLater() with delay(), wrapped in new Promise', () => {
  it('adds up the cart', () =>
    new Promise<void>((done) => {
      const cart = TestBed.inject(CartService);
      cart.totalLater([250, 400, 1000]).subscribe((total) => {
        expect(total).toBe(1650);
        done();
      });
    }));
});
