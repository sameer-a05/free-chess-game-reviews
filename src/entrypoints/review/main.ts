import {NAME} from '../../lib/config'
document.title = NAME
document.querySelector('#app')!.textContent = NAME + ' · Game ' + new URLSearchParams(location.search).get('gameId')
