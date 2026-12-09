import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, afterEach } from 'vitest'
import { todayRepository, writeService } from '@/api'
import { snapshot } from './testing/fixtures'
import TodayView from './TodayView.vue'
import { mockToday, viewOptions } from './testing/harness'
vi.mock('@/api', async (original) => {
  const actual = await original<typeof import('@/api')>()
  return {
    ...actual,
    authRepository: { session: vi.fn() },
    todayRepository: {
      load: vi.fn(),
      compare: vi.fn(),
      runningTasks: vi.fn().mockResolvedValue([]),
    },
    writeService: { submit: vi.fn(), flush: vi.fn() },
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([])
  localStorage.clear()
})
it.each([
  [0, 'без плана', null],
  [30, '30 мин', 30],
  [90, '1 ч 30 мин', 90],
  [240, '4 ч', 240],
] as const)(
  'sets the new-task plan slider to %i minutes and saves the same plan_min',
  async (minutes, label, stored) => {
    mockToday()
    const w = mount(TodayView, viewOptions)
    await flushPromises()
    await w.findAll('.quick-actions button')[1]?.trigger('click')
    await w.get('.task-add-menu button').trigger('click')
    await w.get('input[maxlength="500"]').setValue('Дело А')
    const slider = w.get('input[aria-label="План, минут"]')
    expect(slider.attributes()).toMatchObject({ type: 'range', min: '0', max: '240', step: '5' })
    await slider.setValue(minutes)
    expect(w.get('output[for="task-plan"]').text()).toBe(label)
    await w.get('[data-test-sheet] form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
      kind: 'task_create',
      body: { plan_min: stored },
    })
    w.unmount()
  },
)

it('loads an existing task plan into the same slider and saves editing to plan_min', async () => {
  const data = snapshot()
  data.tasks = [
    {
      id: 'task-a',
      title: 'Дело А',
      weight: 1, main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: 30,
      factMin: null,
    },
  ]
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  await w.get('.menu-button').trigger('click')
  await w.get('.task-popover button').trigger('click')
  expect(w.get('output[for="task-plan"]').text()).toBe('30 мин')
  await w.get('input[aria-label="План, минут"]').setValue(90)
  await w.get('[data-test-sheet] form').trigger('submit')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'task_update',
    body: { id: 'task-a', plan_min: 90 },
  })
  w.unmount()
})

it('keeps oversized legacy plans unchanged until explicitly saving the bounded form', async () => {
  const data = snapshot()
  data.tasks = [
    {
      id: 'task-a',
      title: 'Дело А',
      weight: 1, main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: 300,
      factMin: null,
    },
  ]
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  await w.get('.menu-button').trigger('click')
  await w.get('.task-popover button').trigger('click')
  expect((w.get('input[aria-label="План, минут"]').element as HTMLInputElement).value).toBe('240')
  expect(data.tasks[0]?.planMin).toBe(300)
  expect(writeService.submit).not.toHaveBeenCalled()
  w.unmount()
})

it('selects and saves weight on creation, then edits a stored main-task weight',async()=>{
 mockToday()
 let w=mount(TodayView,viewOptions)
 try{
  await flushPromises();await w.findAll('.quick-actions button')[1]!.trigger('click');await w.get('.task-add-menu button').trigger('click')
  await w.get('input[maxlength="500"]').setValue('Задача А');await w.get('[aria-label="Вес 3"]').trigger('click')
  expect(w.get('[aria-label="Вес 3"]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-test-sheet] form').trigger('submit');await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]![0]).toMatchObject({kind:'task_create',body:{weight:3}})
 }finally{w.unmount()}
 vi.clearAllMocks()
 const data=snapshot();data.mainTaskDone=true;data.tasks=[{id:'task-a',title:'Задача А',main:true,weight:2,doneAt:'2025-01-08T10:00:00Z',timerStartedAt:null,planMin:null,factMin:null}]
 mockToday(data);w=mount(TodayView,viewOptions)
 try{
  await flushPromises();expect(w.get('[aria-label="Вес дела: 2"]').text()).toBe('●●○')
  expect(w.get('svg[aria-label*="главное дело выполнено"] text').text()).toBe('⭐')
  await w.get('.menu-button').trigger('click');await w.get('.task-popover button').trigger('click')
  expect(w.get('[aria-label="Вес 2"]').attributes('aria-pressed')).toBe('true')
  await w.get('[aria-label="Вес 1"]').trigger('click');await w.get('[data-test-sheet] form').trigger('submit');await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]![0]).toMatchObject({kind:'task_update',body:{id:'task-a',weight:1}})
 }finally{w.unmount()}
})
