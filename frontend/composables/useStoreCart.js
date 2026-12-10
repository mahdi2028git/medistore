export function useStoreCart() {
  const cart = useState('store-cart', () => [])
  function add(product) {
    const item = cart.value.find(row => row.id === product.id)
    if (item) item.quantity = Math.min(1000, item.quantity + 1)
    else cart.value.push({ ...product, quantity: 1 })
  }
  return { cart, add }
}
