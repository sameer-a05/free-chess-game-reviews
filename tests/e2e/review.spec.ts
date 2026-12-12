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
  await expect(page.locator('.moves li:last-child')).toContainText('Checkmate, 0-1')
  console.log('Positions',await page.locator('.moves li').allTextContents())
})
