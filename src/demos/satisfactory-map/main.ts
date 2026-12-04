import { mount } from 'svelte'
import '../../index.css'
import '../../styles/themes/solarized.css'
import '../../styles/themes/gruvbox.css'
import '../../styles/themes/latte.css'
import '../../styles/themes/frappe.css'
import '../../styles/themes/macchiato.css'
import '../../styles/themes/mocha.css'
import SatisfactoryMapApp from './SatisfactoryMapApp.svelte'

const target = document.getElementById('satisfactory-map-app')
if (!target) throw new Error('Satisfactory map mount point is missing')
mount(SatisfactoryMapApp, { target })
