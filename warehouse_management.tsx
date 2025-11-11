import React, { useState, useEffect } from 'react';
import { Eye, Plus, Minus, Clock, AlertCircle, LogOut, FileText, Trash2, Package, Filter, Search, X, Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

// Supabase Configuration
const SUPABASE_URL = 'https://nibusuerdhkvvfbadoty.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pYnVzdWVyZGhrdnZmYmFkb3R5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI4ODc5ODYsImV4cCI6MjA3ODQ2Mzk4Nn0.aIomEXoGkN1KGpJSYlpYi-bzSAVuomgbrg1MiysEVTI';

// Types
interface Item {
  id: string;
  room_id: number;
  name: string;
  type: string;
  quantity: number;
  description: string;
  added_date: string;
  fermentation_active: boolean;
  fermentation_start_date?: string;
  fermentation_end_date?: string;
  fermentation_days_remaining: number;
}

interface Room {
  id: number;
  name: string;
  is_fermenting: boolean;
  items?: Item[];
}

interface Operation {
  id: string;
  room_id: number;
  room_name: string;
  type: 'in' | 'out' | 'fermentation_start' | 'fermentation_end';
  item_name: string;
  item_type: string;
  quantity: number;
  date: string;
  time: string;
  notes?: string;
}

interface User {
  id: string;
  username: string;
  password: string;
  role: 'admin' | 'visitor';
}

// Supabase API Helper
async function supabaseRequest(endpoint: string, method: string = 'GET', body?: any) {
  const options: RequestInit = {
    method,
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    }
  };

  if (body && method !== 'GET') {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, options);
  
  if (!response.ok) {
    throw new Error(`Supabase error: ${response.statusText}`);
  }

  return method === 'DELETE' ? null : await response.json();
}

// Database functions
const dbFunctions = {
  async getUsers(): Promise<User[]> {
    return await supabaseRequest('users?select=*');
  },

  async addUser(username: string, password: string): Promise<User> {
    const [user] = await supabaseRequest('users', 'POST', {
      username,
      password,
      role: 'visitor'
    });
    return user;
  },

  async loginUser(username: string, password: string): Promise<User | null> {
    const users = await supabaseRequest(`users?username=eq.${username}&password=eq.${password}&select=*`);
    return users.length > 0 ? users[0] : null;
  },

  async getRooms(): Promise<Room[]> {
    return await supabaseRequest('rooms?select=*&order=id');
  },

  async addRoom(name: string): Promise<Room> {
    const [room] = await supabaseRequest('rooms', 'POST', { name });
    return room;
  },

  async updateRoom(id: number, updates: Partial<Room>): Promise<void> {
    await supabaseRequest(`rooms?id=eq.${id}`, 'PATCH', updates);
  },

  async getItemsByRoom(roomId: number): Promise<Item[]> {
    return await supabaseRequest(`items?room_id=eq.${roomId}&select=*&order=added_date.desc`);
  },

  async addItem(item: Omit<Item, 'id'>): Promise<Item> {
    const [newItem] = await supabaseRequest('items', 'POST', item);
    return newItem;
  },

  async updateItem(id: string, updates: Partial<Item>): Promise<void> {
    await supabaseRequest(`items?id=eq.${id}`, 'PATCH', updates);
  },

  async deleteItem(id: string): Promise<void> {
    await supabaseRequest(`items?id=eq.${id}`, 'DELETE');
  },

  async getOperations(): Promise<Operation[]> {
    return await supabaseRequest('operations?select=*&order=created_at.desc');
  },

  async addOperation(operation: Omit<Operation, 'id'>): Promise<void> {
    await supabaseRequest('operations', 'POST', operation);
  },

  async updateOperation(id: string, updates: Partial<Operation>): Promise<void> {
    await supabaseRequest(`operations?id=eq.${id}`, 'PATCH', updates);
  }
};

// Auth functions
const AUTH_KEY = 'warehouse_auth';
const USER_KEY = 'current_user';

const checkAuth = () => localStorage.getItem(AUTH_KEY) === 'true';

const setAuth = (user: User) => {
  localStorage.setItem(AUTH_KEY, 'true');
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

const getAuthUser = (): User | null => {
  const user = localStorage.getItem(USER_KEY);
  return user ? JSON.parse(user) : null;
};

const clearAuth = () => {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(USER_KEY);
};

const calculateFermentationDays = (endDate: string): number => {
  const now = new Date();
  const end = new Date(endDate);
  const diffTime = end.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};

// Main App
export default function WarehouseApp() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentPage, setCurrentPage] = useState<'dashboard' | 'room' | 'operations' | 'users'>('dashboard');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [showToast, setShowToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);

  useEffect(() => {
    const isAuth = checkAuth();
    setIsLoggedIn(isAuth);
    if (isAuth) {
      setCurrentUser(getAuthUser());
    }
  }, []);

  const toast = (message: string, type: 'success' | 'error' = 'success') => {
    setShowToast({ message, type });
    setTimeout(() => setShowToast(null), 3000);
  };

  const handleLogin = (user: User) => {
    setAuth(user);
    setIsLoggedIn(true);
    setCurrentUser(user);
  };

  const handleLogout = () => {
    clearAuth();
    setIsLoggedIn(false);
    setCurrentUser(null);
    setCurrentPage('dashboard');
  };

  if (!isLoggedIn) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100" dir="rtl">
      {showToast && (
        <div className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg ${
          showToast.type === 'success' ? 'bg-green-500' : 'bg-red-500'
        } text-white`}>
          {showToast.message}
        </div>
      )}
      
      <nav className="bg-white shadow-md border-b">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold text-indigo-600">نظام إدارة المستودع</h1>
            <Badge variant="secondary" className="text-sm">
              {currentUser?.username} ({currentUser?.role === 'admin' ? 'مدير' : 'زائر'})
            </Badge>
          </div>
          <div className="flex gap-3">
            <Button
              variant={currentPage === 'dashboard' ? 'default' : 'outline'}
              onClick={() => setCurrentPage('dashboard')}
            >
              <Package className="ml-2 h-4 w-4" />
              لوحة التحكم
            </Button>
            <Button
              variant={currentPage === 'operations' ? 'default' : 'outline'}
              onClick={() => setCurrentPage('operations')}
            >
              <FileText className="ml-2 h-4 w-4" />
              سجل الحركة
            </Button>
            {isAdmin && (
              <Button
                variant={currentPage === 'users' ? 'default' : 'outline'}
                onClick={() => setCurrentPage('users')}
              >
                إدارة المستخدمين
              </Button>
            )}
            <Button variant="destructive" onClick={handleLogout}>
              <LogOut className="ml-2 h-4 w-4" />
              تسجيل خروج
            </Button>
          </div>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8">
        {currentPage === 'dashboard' && (
          <Dashboard
            onRoomSelect={(roomId) => {
              setSelectedRoomId(roomId);
              setCurrentPage('room');
            }}
            isAdmin={isAdmin}
            toast={toast}
          />
        )}
        
        {currentPage === 'room' && selectedRoomId && (
          <RoomDetail
            roomId={selectedRoomId}
            onBack={() => {
              setCurrentPage('dashboard');
              setSelectedRoomId(null);
            }}
            toast={toast}
          />
        )}
        
        {currentPage === 'operations' && <OperationsLog toast={toast} />}
        
        {currentPage === 'users' && isAdmin && <UsersManagement toast={toast} />}
      </div>
    </div>
  );
}

// Login Page
function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const user = await dbFunctions.loginUser(username, password);
      if (user) {
        onLogin(user);
      } else {
        setError('اسم المستخدم أو كلمة المرور غير صحيحة');
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-500 to-purple-600" dir="rtl">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl text-center">نظام إدارة المستودع</CardTitle>
          <CardDescription className="text-center">قم بتسجيل الدخول للمتابعة</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="username">اسم المستخدم</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="eazn"
                required
                disabled={loading}
              />
            </div>
            <div>
              <Label htmlFor="password">كلمة المرور</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                  جاري التحقق...
                </>
              ) : (
                'تسجيل الدخول'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

// Dashboard Component
function Dashboard({ onRoomSelect, isAdmin, toast }: {
  onRoomSelect: (roomId: number) => void,
  isAdmin: boolean,
  toast: (msg: string, type?: 'success' | 'error') => void
}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewRoomId, setPreviewRoomId] = useState<number | null>(null);

  const loadRooms = async () => {
    try {
      const roomsData = await dbFunctions.getRooms();
      
      const roomsWithItems = await Promise.all(
        roomsData.map(async (room) => {
          const items = await dbFunctions.getItemsByRoom(room.id);
          return { ...room, items };
        })
      );
      
      setRooms(roomsWithItems);
    } catch (error) {
      toast('حدث خطأ في تحميل البيانات', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
    const interval = setInterval(loadRooms, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleAddRoom = async () => {
    try {
      const maxId = Math.max(...rooms.map(r => r.id), 0);
      await dbFunctions.addRoom(`غرفة ${maxId + 1}`);
      toast('تم إضافة غرفة جديدة بنجاح');
      loadRooms();
    } catch (error) {
      toast('حدث خطأ في إضافة الغرفة', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  const fermentingCount = rooms.filter(r => r.is_fermenting).length;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold">لوحة التحكم</h2>
          {fermentingCount > 0 && (
            <Badge variant="secondary" className="text-lg px-4 py-2 mt-2">
              <Clock className="ml-2 h-5 w-5" />
              {fermentingCount} غرفة قيد التخمير
            </Badge>
          )}
        </div>
        {isAdmin && (
          <Button onClick={handleAddRoom} className="bg-indigo-600 hover:bg-indigo-700">
            <Plus className="ml-2 h-4 w-4" />
            إضافة غرفة جديدة
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {rooms.map(room => (
          <RoomCard
            key={room.id}
            room={room}
            onSelect={() => onRoomSelect(room.id)}
            onPreview={() => setPreviewRoomId(room.id)}
          />
        ))}
      </div>

      {previewRoomId && (
        <RoomPreviewDialog
          roomId={previewRoomId}
          onClose={() => setPreviewRoomId(null)}
          onManage={() => {
            onRoomSelect(previewRoomId);
            setPreviewRoomId(null);
          }}
        />
      )}
    </div>
  );
}

// Room Card Component
function RoomCard({ room, onSelect, onPreview }: {
  room: Room,
  onSelect: () => void,
  onPreview: () => void
}) {
  const items = room.items || [];
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const latestItems = items.slice(0, 2);

  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer">
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-xl">{room.name}</CardTitle>
            <CardDescription>
              {items.length} صنف - {totalItems} وحدة
            </CardDescription>
          </div>
          <Button
            size="icon"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              onPreview();
            }}
          >
            <Eye className="h-5 w-5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3" onClick={onSelect}>
        {room.is_fermenting && (
          <Badge variant="secondary" className="w-full justify-center">
            <Clock className="ml-2 h-4 w-4" />
            قيد التخمير
          </Badge>
        )}
        
        {latestItems.length > 0 ? (
          <div className="space-y-2">
            {latestItems.map(item => (
              <div key={item.id} className="text-sm p-2 bg-slate-50 rounded">
                <div className="font-medium">{item.name}</div>
                <div className="text-slate-600 flex justify-between">
                  <span>{item.type}</span>
                  <span>الكمية: {item.quantity}</span>
                </div>
                {item.fermentation_active && item.fermentation_end_date && (
                  <Badge variant="secondary" className="mt-1">
                    {calculateFermentationDays(item.fermentation_end_date)} يوم متبقي
                  </Badge>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-slate-400 py-4">
            لا توجد مواد
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Room Preview Dialog
function RoomPreviewDialog({ roomId, onClose, onManage }: {
  roomId: number,
  onClose: () => void,
  onManage: () => void
}) {
  const [room, setRoom] = useState<Room | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [roomsData, itemsData] = await Promise.all([
          dbFunctions.getRooms(),
          dbFunctions.getItemsByRoom(roomId)
        ]);
        const roomData = roomsData.find(r => r.id === roomId);
        setRoom(roomData || null);
        setItems(itemsData);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [roomId]);

  if (loading || !room) {
    return (
      <Dialog open={true} onOpenChange={onClose}>
        <DialogContent dir="rtl">
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const totalQuantity = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-2xl">{room.name}</DialogTitle>
          <DialogDescription>
            {items.length} صنف - إجمالي {totalQuantity} وحدة
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-3 mt-4">
          {items.length > 0 ? (
            items.map(item => (
              <Card key={item.id}>
                <CardContent className="p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="font-bold text-lg">{item.name}</h4>
                      <p className="text-sm text-slate-600">{item.type}</p>
                    </div>
                    <Badge>{item.quantity} وحدة</Badge>
                  </div>
                  
                  {item.description && (
                    <p className="text-sm text-slate-600 mb-2">{item.description}</p>
                  )}
                  
                  {item.fermentation_active && item.fermentation_end_date && (
                    <Badge variant="secondary" className="mt-2">
                      <Clock className="ml-1 h-3 w-3" />
                      التخمير: {calculateFermentationDays(item.fermentation_end_date)} يوم متبقي
                    </Badge>
                  )}
                  
                  <p className="text-xs text-slate-400 mt-2">
                    أضيف في: {new Date(item.added_date).toLocaleDateString('ar')}
                  </p>
                </CardContent>
              </Card>
            ))
          ) : (
            <div className="text-center text-slate-400 py-8">
              لا توجد مواد في هذه الغرفة
            </div>
          )}
        </div>
        
        <div className="flex gap-2 mt-4">
          <Button onClick={onManage} className="flex-1">
            إدارة الغرفة
          </Button>
          <Button onClick={onClose} variant="outline">
            إغلاق
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Room Detail Component
function RoomDetail({ roomId, onBack, toast }: {
  roomId: number,
  onBack: () => void,
  toast: (msg: string, type?: 'success' | 'error') => void
}) {
  const [room, setRoom] = useState<Room | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInDialog, setShowInDialog] = useState(false);
  const [showOutDialog, setShowOutDialog] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  const loadData = async () => {
    try {
      const [roomsData, itemsData] = await Promise.all([
        dbFunctions.getRooms(),
        dbFunctions.getItemsByRoom(roomId)
      ]);
      const roomData = roomsData.find(r => r.id === roomId);
      setRoom(roomData || null);
      setItems(itemsData);
    } catch (error) {
      toast('حدث خطأ في تحميل البيانات', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 60000);
    return () => clearInterval(interval);
  }, [roomId]);

  const handleAddItem = async (itemData: { name: string, type: string, quantity: number, description: string }) => {
    try {
      const existing = items.find(i => i.name === itemData.name && i.type === itemData.type);
      
      if (existing) {
        await dbFunctions.updateItem(existing.id, {
          quantity: existing.quantity + itemData.quantity
        });
        toast('تم تحديث كمية المادة بنجاح');
      } else {
        await dbFunctions.addItem({
          room_id: roomId,
          name: itemData.name,
          type: itemData.type,
          quantity: itemData.quantity,
          description: itemData.description,
          added_date: new Date().toISOString(),
          fermentation_active: false,
          fermentation_days_remaining: 0
        });
        toast('تم إضافة المادة بنجاح');
      }

      await dbFunctions.addOperation({
        room_id: roomId,
        room_name: room?.name || '',
        type: 'in',
        item_name: itemData.name,
        item_type: itemData.type,
        quantity: itemData.quantity,
        date: new Date().toLocaleDateString('ar'),
        time: new Date().toLocaleTimeString('ar'),
        notes: itemData.description
      });

      setShowInDialog(false);
      loadData();
    } catch (error) {
      toast('حدث خطأ في إضافة المادة', 'error');
    }
  };

  const handleRemoveItem = async (itemName: string, itemType: string, quantity: number, notes: string) => {
    try {
      const existing = items.find(i => i.name === itemName && i.type === itemType);
      
      if (!existing) {
        toast('المادة غير موجودة', 'error');
        return;
      }
      
      if (existing.quantity < quantity) {
        toast('الكمية المطلوبة غير متوفرة', 'error');
        return;
      }

      if (existing.quantity === quantity) {
        await dbFunctions.deleteItem(existing.id);
      } else {
        await dbFunctions.updateItem(existing.id, {
          quantity: existing.quantity - quantity
        });
      }

      await dbFunctions.addOperation({
        room_id: roomId,
        room_name: room?.name || '',
        type: 'out',
        item_name: itemName,
        item_type: itemType,
        quantity,
        date: new Date().toLocaleDateString('ar'),
        time: new Date().toLocaleTimeString('ar'),
        notes
      });

      toast('تم إخراج المادة بنجاح');
      setShowOutDialog(false);
      loadData();
    } catch (error) {
      toast('حدث خطأ في إخراج المادة', 'error');
    }
  };

  const handleStartFermentation = async (item: Item) => {
    if (item.fermentation_active) {
      toast('المادة قيد التخمير بالفعل', 'error');
      return;
    }

    try {
      const startDate = new Date();
      const endDate = new Date(startDate.getTime() + 4 * 24 * 60 * 60 * 1000);

      await dbFunctions.updateItem(item.id, {
        fermentation_active: true,
        fermentation_start_date: startDate.toISOString(),
        fermentation_end_date: endDate.toISOString(),
        fermentation_days_remaining: 4
      });

      await dbFunctions.updateRoom(roomId, { is_fermenting: true });

      await dbFunctions.addOperation({
        room_id: roomId,
        room_name: room?.name || '',
        type: 'fermentation_start',
        item_name: item.name,
        item_type: item.type,
        quantity: item.quantity,
        date: new Date().toLocaleDateString('ar'),
        time: new Date().toLocaleTimeString('ar')
      });

      toast('تم بدء عملية التخمير');
      loadData();
    } catch (error) {
      toast('حدث خطأ في بدء التخمير', 'error');
    }
  };

  const handleDeleteItem = async (item: Item) => {
    if (!confirm(`هل أنت متأكد من حذف "${item.name}"؟`)) return;

    try {
      await dbFunctions.deleteItem(item.id);
      toast('تم حذف المادة');
      loadData();
    } catch (error) {
      toast('حدث خطأ في حذف المادة', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="text-center py-8">
        <p className="text-slate-400">الغرفة غير موجودة</p>
        <Button onClick={onBack} className="mt-4">العودة</Button>
      </div>
    );
  }

  const filteredItems = items.filter(item => {
    if (activeTab === 'all') return true;
    if (activeTab === 'fermenting') return item.fermentation_active;
    if (activeTab === 'ready') return !item.fermentation_active;
    return true;
  });

  const totalQuantity = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <Button variant="ghost" onClick={onBack} className="mb-2">
            ← العودة
          </Button>
          <h2 className="text-3xl font-bold">{room.name}</h2>
          <p className="text-slate-600">
            {items.length} صنف - إجمالي {totalQuantity} وحدة
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setShowInDialog(true)} className="bg-green-600 hover:bg-green-700">
            <Plus className="ml-2 h-4 w-4" />
            إدخال
          </Button>
          <Button onClick={() => setShowOutDialog(true)} variant="destructive">
            <Minus className="ml-2 h-4 w-4" />
            إخراج
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="all">جميع المواد ({items.length})</TabsTrigger>
          <TabsTrigger value="fermenting">
            قيد التخمير ({items.filter(i => i.fermentation_active).length})
          </TabsTrigger>
          <TabsTrigger value="ready">
            جاهزة ({items.filter(i => !i.fermentation_active).length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          {filteredItems.length > 0 ? (
            <div className="bg-white rounded-lg shadow overflow-hidden">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-right">اسم المادة</th>
                    <th className="px-4 py-3 text-right">النوع</th>
                    <th className="px-4 py-3 text-right">الكمية</th>
                    <th className="px-4 py-3 text-right">الوصف</th>
                    <th className="px-4 py-3 text-right">الحالة</th>
                    <th className="px-4 py-3 text-right">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredItems.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium">{item.name}</td>
                      <td className="px-4 py-3">{item.type}</td>
                      <td className="px-4 py-3">
                        <Badge>{item.quantity}</Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{item.description}</td>
                      <td className="px-4 py-3">
                        {item.fermentation_active && item.fermentation_end_date ? (
                          <Badge variant="secondary">
                            <Clock className="ml-1 h-3 w-3" />
                            {calculateFermentationDays(item.fermentation_end_date)} يوم
                          </Badge>
                        ) : (
                          <Badge variant="outline">جاهز</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStartFermentation(item)}
                            disabled={item.fermentation_active}
                          >
                            تخمير
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteItem(item)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-slate-400">
                لا توجد مواد في هذا التصنيف
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {showInDialog && (
        <ItemDialog
          title="إدخال مادة"
          onClose={() => setShowInDialog(false)}
          onSubmit={handleAddItem}
        />
      )}

      {showOutDialog && (
        <OutDialog
          onClose={() => setShowOutDialog(false)}
          onSubmit={handleRemoveItem}
        />
      )}
    </div>
  );
}

// Item Dialog
function ItemDialog({ title, onClose, onSubmit }: {
  title: string,
  onClose: () => void,
  onSubmit: (item: { name: string, type: string, quantity: number, description: string }) => void
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [quantity, setQuantity] = useState('');
  const [description, setDescription] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name,
      type,
      quantity: parseInt(quantity),
      description
    });
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>اسم المادة</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label>نوع المادة</Label>
            <Input value={type} onChange={(e) => setType(e.target.value)} required />
          </div>
          <div>
            <Label>الكمية</Label>
            <Input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>الملاحظات</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">تأكيد الإدخال</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Out Dialog
function OutDialog({ onClose, onSubmit }: {
  onClose: () => void,
  onSubmit: (name: string, type: string, quantity: number, notes: string) => void
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(name, type, parseInt(quantity), notes);
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>إخراج مادة</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>اسم المادة</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label>نوع المادة</Label>
            <Input value={type} onChange={(e) => setType(e.target.value)} required />
          </div>
          <div>
            <Label>الكمية</Label>
            <Input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>الملاحظات</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" className="flex-1">
              تأكيد الإخراج
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Operations Log
function OperationsLog({ toast }: { toast: (msg: string, type?: 'success' | 'error') => void }) {
  const [operations, setOperations] = useState<Operation[]>([]);
  const [filterType, setFilterType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingOp, setEditingOp] = useState<Operation | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOperations = async () => {
    try {
      const ops = await dbFunctions.getOperations();
      setOperations(ops);
    } catch (error) {
      toast('حدث خطأ في تحميل السجل', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOperations();
  }, []);

  const handleEditOperation = async (updatedData: Partial<Operation>) => {
    if (!editingOp) return;
    
    try {
      await dbFunctions.updateOperation(editingOp.id, updatedData);
      setEditingOp(null);
      toast('تم تعديل العملية بنجاح');
      loadOperations();
    } catch (error) {
      toast('حدث خطأ في تعديل العملية', 'error');
    }
  };

  const filteredOperations = operations.filter(op => {
    const matchesFilter = filterType === 'all' || op.type === filterType;
    const matchesSearch = searchQuery === '' || 
      op.item_name.includes(searchQuery) ||
      op.room_name.includes(searchQuery) ||
      op.item_type.includes(searchQuery);
    return matchesFilter && matchesSearch;
  });

  const getOperationColor = (type: string) => {
    switch (type) {
      case 'in': return 'bg-green-100 text-green-800';
      case 'out': return 'bg-red-100 text-red-800';
      case 'fermentation_start': return 'bg-orange-100 text-orange-800';
      case 'fermentation_end': return 'bg-blue-100 text-blue-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const getOperationLabel = (type: string) => {
    switch (type) {
      case 'in': return 'إدخال';
      case 'out': return 'إخراج';
      case 'fermentation_start': return 'بدء تخمير';
      case 'fermentation_end': return 'انتهاء تخمير';
      default: return type;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-bold">سجل الحركة</h2>
        <Badge variant="secondary" className="text-lg px-4 py-2">
          إجمالي العمليات: {operations.length}
        </Badge>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex gap-4 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-slate-400" />
                <Input
                  placeholder="بحث..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="px-3 py-2 border rounded-md"
              >
                <option value="all">جميع العمليات</option>
                <option value="in">إدخال</option>
                <option value="out">إخراج</option>
                <option value="fermentation_start">بدء تخمير</option>
                <option value="fermentation_end">انتهاء تخمير</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {filteredOperations.length > 0 ? (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-right">التاريخ</th>
                <th className="px-4 py-3 text-right">الوقت</th>
                <th className="px-4 py-3 text-right">نوع العملية</th>
                <th className="px-4 py-3 text-right">الغرفة</th>
                <th className="px-4 py-3 text-right">المادة</th>
                <th className="px-4 py-3 text-right">النوع</th>
                <th className="px-4 py-3 text-right">الكمية</th>
                <th className="px-4 py-3 text-right">الملاحظات</th>
                <th className="px-4 py-3 text-right">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredOperations.map(op => (
                <tr key={op.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">{op.date}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{op.time}</td>
                  <td className="px-4 py-3">
                    <Badge className={getOperationColor(op.type)}>
                      {getOperationLabel(op.type)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-medium">{op.room_name}</td>
                  <td className="px-4 py-3">{op.item_name}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{op.item_type}</td>
                  <td className="px-4 py-3">
                    <Badge variant="outline">{op.quantity}</Badge>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {op.notes || '-'}
                  </td>
                  <td className="px-4 py-3">
                    {(op.type === 'in' || op.type === 'out') && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingOp(op)}
                      >
                        تعديل
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-slate-400">
            {searchQuery || filterType !== 'all' 
              ? 'لا توجد نتائج مطابقة للبحث'
              : 'لا توجد عمليات مسجلة'}
          </CardContent>
        </Card>
      )}

      {editingOp && (
        <EditOperationDialog
          operation={editingOp}
          onClose={() => setEditingOp(null)}
          onSave={handleEditOperation}
        />
      )}
    </div>
  );
}

// Edit Operation Dialog
function EditOperationDialog({ operation, onClose, onSave }: {
  operation: Operation,
  onClose: () => void,
  onSave: (data: Partial<Operation>) => void
}) {
  const [quantity, setQuantity] = useState(operation.quantity.toString());
  const [notes, setNotes] = useState(operation.notes || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      quantity: parseInt(quantity),
      notes
    });
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>تعديل العملية</DialogTitle>
          <DialogDescription>
            {operation.item_name} - {operation.room_name}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>الكمية</Label>
            <Input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>الملاحظات</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">حفظ التعديلات</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Users Management
function UsersManagement({ toast }: { toast: (msg: string, type?: 'success' | 'error') => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadUsers = async () => {
    try {
      const usersData = await dbFunctions.getUsers();
      setUsers(usersData);
    } catch (error) {
      toast('حدث خطأ في تحميل المستخدمين', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleAddUser = async (username: string, password: string) => {
    try {
      if (users.find(u => u.username === username)) {
        toast('اسم المستخدم موجود بالفعل', 'error');
        return;
      }

      await dbFunctions.addUser(username, password);
      toast('تم إضافة المستخدم بنجاح');
      setShowAddDialog(false);
      loadUsers();
    } catch (error) {
      toast('حدث خطأ في إضافة المستخدم', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-bold">إدارة المستخدمين</h2>
        <Button onClick={() => setShowAddDialog(true)} className="bg-indigo-600 hover:bg-indigo-700">
          <Plus className="ml-2 h-4 w-4" />
          إضافة حساب زائر
        </Button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-right">اسم المستخدم</th>
              <th className="px-4 py-3 text-right">الصلاحية</th>
              <th className="px-4 py-3 text-right">تاريخ الإضافة</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map(user => (
              <tr key={user.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{user.username}</td>
                <td className="px-4 py-3">
                  <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                    {user.role === 'admin' ? 'مدير' : 'زائر'}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-sm text-slate-600">
                  {user.username === 'eazn' ? 'حساب افتراضي' : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAddDialog && (
        <AddUserDialog
          onClose={() => setShowAddDialog(false)}
          onAdd={handleAddUser}
        />
      )}
    </div>
  );
}

// Add User Dialog
function AddUserDialog({ onClose, onAdd }: {
  onClose: () => void,
  onAdd: (username: string, password: string) => void
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAdd(username, password);
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>إضافة حساب زائر جديد</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>اسم المستخدم</Label>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="أدخل اسم المستخدم"
              required
            />
          </div>
          <div>
            <Label>كلمة المرور</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="أدخل كلمة المرور"
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">إضافة المستخدم</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}