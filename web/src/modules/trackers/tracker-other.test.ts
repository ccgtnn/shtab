import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { authRepository, todayRepository, writeService } from '@/api'
import TrackerSettingsView from './TrackerSettingsView.vue'
import { snapshot } from './testing/fixtures'
vi.mock('@/api', async (original) => ({
  ...(await original<typeof import('@/api')>()),
  authRepository: { session: vi.fn() },
  todayRepository: { trackers: vi.fn(), load: vi.fn() },
  writeService: { flush: vi.fn(), submit: vi.fn() },
}))
afterEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
})
it('groups trackers in category order, offers Other last, and submits it through tracker_write', async () => {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'user-a' })
  vi.mocked(todayRepository.load).mockResolvedValue(snapshot())
  vi.mocked(todayRepository.trackers).mockResolvedValue(
    (['other', 'symptoms', 'body', 'habits', 'pills'] as const).map((group, i) => ({
      id: `tracker-${i}`,
      name: `Трекер ${i}`,
      group,
      kind: 'check',
      impact: 1,
      scheduleType: 'daily',
      scheduleDays: [],
      time: null,
      unit: null,
      startsOn: '2025-01-01',
      marked: false,
      bool: null,
      number: null,
      available: true,
    })),
  )
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: false })
  const w = mount(TrackerSettingsView, {
    global: {
      stubs: {
        RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        Sheet: { props: ['open'], template: '<section v-if="open"><slot /></section>' },
      },
    },
  })
  await flushPromises()
  expect(w.findAll('.tracker-group h2').map((h) => h.text())).toEqual([
    'Таблетки',
    'Привычки',
    'Тело',
    'Симптомы',
    'Прочее',
  ])
  expect(w.get('header a').text()).toBe('Назад')
  expect(w.get('header a').attributes('href')).toBe('/trackers')
  await w.get('.tracker-add').trigger('click')
  expect(w.get('[aria-label="Группа"]').findAll('option').at(-1)?.text()).toBe('Прочее')
  await w.get('input[maxlength="200"]').setValue('Трекер А')
  await w.get('[aria-label="Группа"]').setValue('other')
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    module: 'tracker-v1a',
    body: { grp: 'other', name: 'Трекер А' },
  })
  w.unmount()
})
