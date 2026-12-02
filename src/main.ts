
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import { initializeTheme } from './composables/useTheme'
import './styles.css'

initializeTheme()
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/projects' },
    { path: '/projects', name: 'projects', component: () => import('./features/projects/ProjectsView.vue') },
    { path: '/p/:id/er', name: 'er', component: () => import('./features/er/EditorView.vue'), props: true },
    { path: '/p/:id/relational', name: 'relational', component: () => import('./features/relational/RelationalView.vue'), props: true },
    { path: '/p/:id/sql', name: 'sql', component: () => import('./features/sql/SqlView.vue'), props: true },
    { path: '/:pathMatch(.*)*', redirect: '/projects' },
  ],
})
createApp(App).use(createPinia()).use(router).mount('#app')
