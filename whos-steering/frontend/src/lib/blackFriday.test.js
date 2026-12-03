import {currentCartItem} from '../context';

test('persisted carts reprice airbags and do not compound wheel reductions',()=>{
 const airbag=currentCartItem({price:169.99,config:{productType:'airbag-cover',infinitiLogoFinish:'LED'}});
 expect(airbag.price).toBe(329.98);
 const wheel={price:494.99,regularPrice:549.99,config:{brand:'BMW'}};
 expect(currentCartItem(wheel).price).toBe(549.99);
 expect(currentCartItem(currentCartItem(wheel))).toEqual(currentCartItem(wheel));
 const stock={price:399.99,config:{brand:'BMW',isPreset:true,readyToShip:true}};
 expect(currentCartItem(stock)).toEqual(stock);
});
