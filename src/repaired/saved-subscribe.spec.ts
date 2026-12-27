import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../app/cart.service';

describe('saved$ checked in subscribe(), repaired', () => {
  it('announces the saved cart', async () => {
    const cart = TestBed.inject(CartService);
    const id = firstValueFrom(cart.saved$);
    cart.save('c-42');
    expect(await id).toBe('c-42');
  });
});
