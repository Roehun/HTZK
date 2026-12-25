export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/learning/index',
    'pages/learning/bank',
    'pages/docs/index',
    'pages/profile/index',
    'pages/login/index',
    'pages/bind/index',
    'pages/practice/index',
    'pages/book/index',
    'pages/exams/index',
    'pages/exam/detail',
    'pages/exam/attempt',
    'pages/exam/result',
    'pages/docs/detail',
    'pages/docs/favorites'
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#f4f6f9',
    navigationBarTitleText: 'HTZK',
    navigationBarTextStyle: 'black'
  },
  tabBar: {
    custom: true,
    color: '#6b7686',
    selectedColor: '#2f6bd8',
    backgroundColor: '#ffffff',
    borderStyle: 'white',
    list: [
      { pagePath: 'pages/index/index', text: '首页' },
      { pagePath: 'pages/learning/index', text: '学习' },
      { pagePath: 'pages/docs/index', text: '公文' },
      { pagePath: 'pages/profile/index', text: '我的' }
    ]
  }
})
