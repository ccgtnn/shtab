import { beforeEach,expect,it,vi } from 'vitest'
import { loadSleepHistory } from './sleep-history'
import { overviewRepository } from './overview'
const mocks=vi.hoisted(()=>({first:vi.fn(),from:vi.fn()}))
vi.mock('./client',()=>({getClient:()=>({from:mocks.from})}))
vi.mock('./overview',()=>({overviewRepository:{days:vi.fn(async()=>[])}}))
beforeEach(()=>{
 const chain={select:()=>chain,eq:()=>chain,is:()=>chain,lte:()=>chain,order:()=>chain,limit:mocks.first}
 mocks.from.mockReturnValue(chain);mocks.first.mockResolvedValue({data:[{date:'2024-01-01'}],error:null})
})
it('loads more than 400 days as non-overlapping bounded requests',async()=>{
 await loadSleepHistory('2025-03-01')
 expect(overviewRepository.days).toHaveBeenNthCalledWith(1,'2024-01-01','2025-02-03')
 expect(overviewRepository.days).toHaveBeenNthCalledWith(2,'2025-02-04','2025-03-01')
 expect(overviewRepository.days).toHaveBeenCalledTimes(2)
})
it('does not request days without any sleep and surfaces discovery errors',async()=>{
 mocks.first.mockResolvedValue({data:[],error:null});expect(await loadSleepHistory('2025-03-01')).toEqual([])
 expect(overviewRepository.days).not.toHaveBeenCalled()
 mocks.first.mockResolvedValue({data:null,error:{code:'failed'}})
 await expect(loadSleepHistory('2025-03-01')).rejects.toThrow('Не удалось')
})
