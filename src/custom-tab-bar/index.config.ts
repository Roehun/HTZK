// 自定义 tabBar 必须以自定义组件形式产出：
// component 声明组件身份，usingComponents 引入 Taro 的递归模板组件
export default {
  component: true,
  styleIsolation: 'apply-shared',
  usingComponents: {
    comp: '../comp'
  }
}
