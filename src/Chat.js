import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';

function formatFlat(flat, criteria = []) {
    const highlight = (key, label, value, unit = 'm', extraLabel = "") => (
        <div>
            <span className={['id', 'price', 'rooms'].includes(key) || criteria.includes(key) ? "font-bold" : ""}>
                {label}: {value}{unit}{extraLabel && ` (${extraLabel})`}
            </span>
        </div>
    );

    return (
        <div className="bg-blue-50 rounded-xl p-4 shadow text-sm h-full">
            {highlight("id", "📌 ID", flat.id, "")}
            {highlight("price", "💰 Cena", flat.price, " zł", "")}
            {highlight("rooms", "🛏️ Pokoje", flat.rooms, "", "")}
            {flat.distance_AGH && highlight("distance_AGH", "🎓 AGH", flat.distance_AGH.toFixed(0))}
            {flat.distance_AWF && highlight("distance_AKF", "🎓 AKF", flat.distance_AWF.toFixed(0))}
            {flat.distance_UR && highlight("distance_UR", "🎓 UR", flat.distance_UR.toFixed(0))}
            {flat.distance_Cinema && highlight("distance_Cinema", "🎬 Kino", flat.distance_Cinema.toFixed(0), "m", flat.name_Cinema)}
            {flat.distance_Stop && highlight("distance_Stop", "🚌 Przystanek", flat.distance_Stop.toFixed(0), "m", flat.name_Stop)}
            {flat.distance_Park && highlight("distance_Park", "🌳 Park", flat.distance_Park.toFixed(0), "m", flat.name_Park)}
            {flat.distance_Fitness && highlight("distance_Fitness", "🏋️ Fitness", flat.distance_Fitness.toFixed(0), "m", flat.name_Fitness)}
            {flat.distance_Shop && highlight("distance_Shop", "🛒 Sklep", flat.distance_Shop.toFixed(0), "m", flat.name_Shop)}
            {flat.distance_Restaurant && highlight("distance_Restaurant", "🍽️ Restauracja", flat.distance_Restaurant.toFixed(0), "m", flat.name_Restaurant)}
            {flat.TOPSIS_score !== undefined && <div>TOPSIS score: {flat.TOPSIS_score.toFixed(4)}</div>}
            {flat.VIKOR_score !== undefined && <div>VIKOR score: {flat.VIKOR_score.toFixed(4)}</div>}
        </div>
    );
}

function Chat() {
    const [availableChats, setAvailableChats] = useState([]);
    const [chatTitles, setChatTitles] = useState({});
    const [currentChatId, setCurrentChatId] = useState(() => localStorage.getItem('current_chat_id') || uuidv4());
    const [query, setQuery] = useState('');
    const [messages, setMessages] = useState([]);
    const [criteria, setCriteria] = useState([]);
    const [weights, setWeights] = useState({});
    const [loading, setLoading] = useState(false);
    const [recommendation, setRecommendation] = useState(null);
    const [showRecommendation, setShowRecommendation] = useState(false);
    const bottomRef = useRef(null);

    useEffect(() => {
        const saved = localStorage.getItem('chat_' + currentChatId);
        setMessages(saved ? JSON.parse(saved) : []);
    }, [currentChatId]);

    useEffect(() => {
        localStorage.setItem('chat_' + currentChatId, JSON.stringify(messages));
        localStorage.setItem('current_chat_id', currentChatId);
        const allKeys = Object.keys(localStorage).filter(k => k.startsWith('chat_') && !k.startsWith('chat_title_'));
        const chats = allKeys.map(k => k.replace('chat_', ''));
        const titles = {};
        chats.forEach(id => {
            const title = localStorage.getItem('chat_title_' + id);
            titles[id] = title || id.slice(0, 8);
        });
        setAvailableChats(chats);
        setChatTitles(titles);
    }, [messages, currentChatId]);

    useEffect(() => {
        if (bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, showRecommendation]);

    const handleSend = async () => {
        if (!query.trim()) return;
        setShowRecommendation(false);
        setRecommendation(null);
        const newMessages = [...messages, { role: 'user', content: query }];
        setMessages(newMessages);
        setLoading(true);
        try {
            const res = await axios.post('http://localhost:8000/analyze', {
                messages: newMessages.filter(m => m.role === 'user')
            });
            const response = res.data;
            setCriteria(response.criteria || []);
            setWeights(response.weights || {});
            const copied = JSON.parse(JSON.stringify(response));
            copied.criteria = response.criteria || [];
            const updatedMessages = [...newMessages, { role: 'bot', content: copied }];
            setMessages(updatedMessages);
        } catch (error) {
            console.error(error);
            setMessages([...newMessages, { role: 'bot', content: { message: 'Błąd podczas połączenia z backendem.' } }]);
        }
        setQuery('');
        setLoading(false);
    };

    const handleRecommendation = async () => {
        try {
            const lastBotMessage = [...messages].reverse().find(m => m.role === 'bot' && m.content?.llm_results);
            if (!lastBotMessage || !lastBotMessage.content.llm_results) {
                setRecommendation("Brak wyników mieszkań do rekomendacji.");
                setShowRecommendation(true);
                return;
            }
            const flats = lastBotMessage.content.llm_results;
            const res = await axios.post('http://localhost:8000/explain', {
                criteria,
                weights,
                flats
            });
            setRecommendation(res.data.explanation);
            setShowRecommendation(true);
        } catch (error) {
            console.error("Błąd rekomendacji:", error);
            setRecommendation("Błąd podczas generowania rekomendacji.");
            setShowRecommendation(true);
        }
    };

    const handleNewConversation = () => {
        const newId = uuidv4();
        const title = prompt("Podaj nazwę nowej rozmowy:", "Nowa rozmowa");
        if (title) {
            localStorage.setItem('chat_title_' + newId, title);
            setCurrentChatId(newId);
            setMessages([]);
            setCriteria([]);
            setWeights({});
            setRecommendation(null);
            setShowRecommendation(false);
        }
    };

    const handleRename = (id) => {
        const newTitle = prompt("Nowa nazwa rozmowy:", chatTitles[id] || id.slice(0, 8));
        if (newTitle) {
            localStorage.setItem('chat_title_' + id, newTitle);
            setChatTitles({ ...chatTitles, [id]: newTitle });
        }
    };

    const handleDelete = (id) => {
        if (window.confirm("Czy na pewno chcesz usunąć tę rozmowę?")) {
            localStorage.removeItem('chat_' + id);
            localStorage.removeItem('chat_title_' + id);
            if (id === currentChatId) {
                handleNewConversation();
            } else {
                setAvailableChats(availableChats.filter(cid => cid !== id));
            }
        }
    };

    return (
        <div className="bg-gray-200 min-h-screen pt-32 p-6 flex flex-col items-center">
            <div className="fixed top-0 left-0 w-full z-10 bg-white shadow px-4 py-2 border-b flex flex-col md:flex-row items-start md:items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                    {availableChats.map(id => (
                        <div key={id} className="flex items-center space-x-1">
                            <button onClick={() => setCurrentChatId(id)} className={`text-xs px-2 py-1 rounded-xl ${id === currentChatId ? 'bg-blue-500 text-white' : 'bg-white border'}`}>
                                {chatTitles[id] || id.slice(0, 8)}
                            </button>
                            <button onClick={() => handleRename(id)} className="text-xs text-gray-500">✏️</button>
                            <button onClick={() => handleDelete(id)} className="text-xs text-red-500">🗑️</button>
                        </div>
                    ))}
                </div>
                <button onClick={handleNewConversation} className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded-xl">➕ Nowa rozmowa</button>
            </div>
            <div className="w-full max-w-7xl">
                <div className="space-y-4">
                    {messages.map((msg, idx) => {
                        const localCriteria = msg.content?.criteria || [];
                        return (
                            <div key={idx} className={`p-3 rounded-xl text-sm max-w-5xl w-full ${msg.role === 'user' ? 'bg-blue-200 self-end ml-auto' : 'bg-white shadow self-start mr-auto'}`}>
                                {typeof msg.content === 'string' && <p>{msg.content}</p>}
                                {msg.content?.message && <p>{msg.content.message}</p>}
                                {msg.content?.llm_results && (
                                    <div className="mt-2">
                                        <p className="font-bold">🔍 Wyniki LLM:</p>
                                        {msg.content.llm_results.length === 0 || msg.content.llm_results[0]?.info ? (
                                            <div className="text-sm text-red-700 bg-red-100 p-3 rounded-xl mt-2">
                                                {msg.content.llm_results[0]?.info || 'Brak wyników spełniających kryteria.'}
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                                {msg.content.llm_results.map((flat, i) => (
                                                    <div key={i}>{formatFlat(flat, localCriteria)}</div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                                {msg.content?.topsis_results?.length > 0 && (
                                    <div>
                                        <p className="font-bold mt-4">📊 TOPSIS:</p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                            {msg.content.topsis_results.map((flat, i) => (
                                                <div key={i}>{formatFlat(flat, localCriteria)}</div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {msg.content?.vikor_results?.length > 0 && (
                                    <div>
                                        <p className="font-bold mt-4">📊 VIKOR:</p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                            {msg.content.vikor_results.map((flat, i) => (
                                                <div key={i}>{formatFlat(flat, localCriteria)}</div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {showRecommendation && recommendation && (
                        <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4 my-4 max-w-3xl mx-auto">
                            <strong className="block mb-2">📢 Rekomendacja LLM:</strong>
                            <p>{recommendation}</p>
                        </div>
                    )}
                    <div ref={bottomRef} />
                </div>

                {criteria.length > 0 && (
                    <div className="my-4 text-center">
                        <button
                            onClick={handleRecommendation}
                            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-xl"
                        >
                            💡 Pokaż rekomendację mieszkania
                        </button>
                    </div>
                )}

                <div className="mt-6 flex">
                    <textarea
                        rows={2}
                        className="flex-grow p-3 border border-gray-300 rounded-l-xl text-sm"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder='Wprowadź zapytanie np. "Wyszukaj mieszkanie blisko AGH poniżej 3000 złotych"'
                    />
                    <button
                        onClick={handleSend}
                        disabled={loading}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-r-xl"
                    >
                        {loading ? '⏳' : 'Wyślij'}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default Chat;
