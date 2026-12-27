import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CartService } from '../app/cart.service';

// A test that checks something without calling expect(): expectOne() and
// verify() throw when the request is missing or unexpected. A rule that
// every test must call expect() reports it anyway.
describe('totalFromServer() without expect()', () => {
  it('asks the server for the cart', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const cart = TestBed.inject(CartService);
    const http = TestBed.inject(HttpTestingController);

    cart.totalFromServer('c-42').subscribe();
    http.expectOne('/api/carts/c-42');
    http.verify();
  });
});
