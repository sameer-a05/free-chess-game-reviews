import {test,expect} from './extension'
import {readFileSync} from 'node:fs'
import {DEPTH_STANDARD} from '../../src/lib/config'
const trap=readFileSync('tests/fixtures/blackburne.pgn','utf8')
test('Blackburne trap reaches depth on every search and skips final mate',async({page,root})=>{
  const depths:number[]=[]
  page.on('console',m=>{
    if(m.text().startsWith('Stockfish position')) depths.push(Number(m.text().split(' ').pop()))
  })
  await page.goto(root+'/review.html')
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()
  await expect(page.locator('#status')).toHaveText('Analysis complete',{timeout:150000})
  expect(depths).toEqual([...Array(14).fill(DEPTH_STANDARD),0])
  const snapshot=async(name:string)=>{
    await page.waitForTimeout(400)
    await page.screenshot({path:"docs/screenshots/"+name+".png"})
    expect(await page.evaluate(()=>[document.documentElement.scrollHeight,document.documentElement.scrollWidth])).toEqual([800,1280])
  }
  const move=(n:number)=>page.locator('[data-ply="'+n+'"]')
  console.log('Move labels',await page.locator('.moves button').evaluateAll(buttons=>buttons.map(b=>[b.textContent,b.getAttribute('data-label'),b.getAttribute('data-best')])))
  await snapshot('start')
  await move(9).click()
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(2)
  await snapshot('mid-game')
  await page.keyboard.press('End')
  for(const selector of ['#bar','.detail','#evaluation'])await expect(page.locator(selector)).toContainText('Checkmate, 0-1')
  await snapshot('end')
  await expect(move(6)).toHaveAttribute('data-label',/Inaccuracy|Mistake|Blunder/)
  await expect(move(7)).toHaveAttribute('data-label',/Mistake|Blunder/)
  await expect(move(9)).toHaveAttribute('data-label','Blunder')
  await expect(move(9)).toHaveAttribute('data-best','Bxf7+')
  await expect(move(14)).toHaveAttribute('data-label','Best')
  await page.locator('#chart').click()
  await expect(move(7)).toHaveAttribute('aria-current','step')
  await page.keyboard.press('ArrowLeft')
  await expect(move(6)).toHaveAttribute('aria-current','step')
  await page.locator('#flip').click()
  await expect(page.locator('#board')).toHaveClass(/orientation-black/)
  await page.locator('.controls label').click()
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(1)
})
