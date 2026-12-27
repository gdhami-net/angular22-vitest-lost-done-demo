import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../app/cart.service';

describe('totalFromServer() with HttpTestingController, repaired', () => {
  it('adds up the cart', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const cart = TestBed.inject(CartService);
    const http = TestBed.inject(HttpTestingController);

    const total = firstValueFrom(cart.totalFromServer('c-42'));
    http.expectOne('/api/carts/c-42').flush({ prices: [250, 400, 1000] });
    expect(await total).toBe(1650);
  });
});
