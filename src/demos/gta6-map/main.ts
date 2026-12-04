import { mount } from 'svelte'
import '../../index.css'
import '../../styles/themes/solarized.css'
import '../../styles/themes/gruvbox.css'
import '../../styles/themes/latte.css'
import '../../styles/themes/frappe.css'
import '../../styles/themes/macchiato.css'
import '../../styles/themes/mocha.css'
import Gta6MapApp from './Gta6MapApp.svelte'

const target = document.getElementById('gta6-map-app')
if (!target) throw new Error('GTA VI map prototype mount point is missing')
mount(Gta6MapApp, { target })
