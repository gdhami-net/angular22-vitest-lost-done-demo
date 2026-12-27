import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

describe('totalFromServer() with HttpTestingController', () => {
  it('adds up the cart', (done: DoneFn) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const cart = TestBed.inject(CartService);
    const http = TestBed.inject(HttpTestingController);

    cart.totalFromServer('c-42').subscribe((total) => {
      expect(total).toBe(1650);
      done();
    });
    http.expectOne('/api/carts/c-42').flush({ prices: [250, 400, 1000] });
  });
});
