export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/learning/index',
    'pages/docs/index',
    'pages/profile/index',
    'pages/bind/index',
    'pages/practice/index',
    'pages/book/index',
    'pages/exams/index',
    'pages/exam/detail',
    'pages/exam/attempt',
    'pages/exam/result',
    'pages/docs/detail',
    'pages/profile/phone'
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#f5f6f1',
    navigationBarTitleText: 'HTZK',
    navigationBarTextStyle: 'black'
  },
  tabBar: {
    color: '#8a8f8a',
    selectedColor: '#2f6b4f',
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
