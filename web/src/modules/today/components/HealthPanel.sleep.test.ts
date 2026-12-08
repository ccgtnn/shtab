import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import HealthPanel from './HealthPanel.vue'
import { snapshot } from '../testing/fixtures'
import { health } from '../testing/harness'
const props=()=>({snapshot:snapshot(),health:{...health},comparison:null,period:'week' as const,expanded:false})
const options={global:{stubs:{Sheet:{props:['open'],template:'<section><slot /></section>'},SleepCharts:true}}}
it.each([[8,'green'],[7.9,'yellow'],[5,'yellow'],[4.9,'red']])('shows SQL score %s with the matching boundary colour',async(value,tone)=>{
 const data=props();data.snapshot.sleep={id:'fictional-sleep',bedMinute:1380,wakeMinute:1980,duration:600,score:value as number,segments:[]}
 const w=mount(HealthPanel,{props:data,...options})
 expect(w.get('[role="meter"]').attributes('aria-valuenow')).toBe(String(value))
 expect(w.get('.sleep-score-track i').attributes('style')).toContain(`var(--${tone})`)
 expect(w.get('.sleep-score').text()).toContain(String(value).replace('.',',')+(Number.isInteger(value)?',0':''))
 await w.get('.sleep-score').trigger('click')
 expect(w.text()).toContain('До 5 баллов за отбой к 23:00 и до 5 за подъём к 09:00')
 w.unmount()
})
it('omits score without a recorded score and retains both graph actions',async()=>{
 const w=mount(HealthPanel,{props:props(),...options})
 expect(w.find('[role="meter"]').exists()).toBe(false)
 await w.get('[aria-label="График подъёма"]').trigger('click')
 expect(w.getComponent({name:'SleepCharts'}).attributes('open')).toBe('true')
 w.unmount()
})
