import Navbar from './Navbar';
import Sidebar from './Sidebar';
import { useStore } from '../store/useStore';

export default function Layout({ children }) {
  const { sidebarOpen } = useStore();
  
  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <Navbar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className={`flex-1 overflow-y-auto transition-all duration-300 ${sidebarOpen ? 'ml-0' : ''}`}>
          <div className="p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

