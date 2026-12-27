import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../app/cart.service';

describe('saved$ with subscribe(() => done()), repaired', () => {
  it('announces the save', async () => {
    const cart = TestBed.inject(CartService);
    const saved = firstValueFrom(cart.saved$);
    cart.save('c-42');
    await expect(saved).resolves.toBe('c-42');
  });
});
