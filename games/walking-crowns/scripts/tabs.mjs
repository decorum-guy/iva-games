import assert from 'node:assert/strict';

// Exercise the real key, including the wrap in both directions. The portal
// remains mounted behind this view. A locator.focus() would hide that defect.
export async function tabOrder(page,root='.wc-layer') {
  await page.waitForFunction(sel=>document.activeElement?.matches(sel+' [data-main]'),root);
  const selected=()=>page.evaluate(sel=>{
    const container=document.querySelector(sel);
    const current=document.activeElement;
    if(!container?.contains(current))return {index:-1,count:0};
    const items=[...container.querySelectorAll('button,a[href],input,select,[tabindex]')]
      .filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&el.getClientRects().length);
    return {index:items.indexOf(current),count:items.length};
  },root);
  const {index:start,count}=await selected();
  assert(count>1);
  assert(start>=0);
  for(const sign of [1,-1]){
    for(let i=1;i<=count;i++){
      await page.keyboard.press(sign===1?'Tab':'Shift+Tab');
      assert.equal((await selected()).index,(start+sign*i+count)%count,'Tab must reach a visible game action');
    }
  }
  return count;
}
